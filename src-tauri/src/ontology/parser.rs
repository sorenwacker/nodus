//! RDF parsing for ontology import
//!
//! Supports Turtle, RDF/XML, and basic JSON-LD formats.

use super::types::*;
use rio_api::model::{Literal, NamedNode, Subject, Term, Triple};
use rio_api::parser::TriplesParser;
use rio_turtle::TurtleParser;
use rio_xml::RdfXmlParser;
use std::cell::RefCell;
use std::collections::HashMap;
use std::fs;
use std::io::BufReader;
use std::path::Path;

/// Well-known RDF/OWL namespaces
const RDF_TYPE: &str = "http://www.w3.org/1999/02/22-rdf-syntax-ns#type";
const RDFS_LABEL: &str = "http://www.w3.org/2000/01/rdf-schema#label";
const RDFS_COMMENT: &str = "http://www.w3.org/2000/01/rdf-schema#comment";
const RDFS_SUBCLASS_OF: &str = "http://www.w3.org/2000/01/rdf-schema#subClassOf";
const RDFS_DOMAIN: &str = "http://www.w3.org/2000/01/rdf-schema#domain";
const RDFS_RANGE: &str = "http://www.w3.org/2000/01/rdf-schema#range";
const SCHEMA_DOMAIN_INCLUDES: &str = "http://schema.org/domainIncludes";
const SCHEMA_RANGE_INCLUDES: &str = "http://schema.org/rangeIncludes";
// Also handle https variant
const SCHEMA_DOMAIN_INCLUDES_HTTPS: &str = "https://schema.org/domainIncludes";
const SCHEMA_RANGE_INCLUDES_HTTPS: &str = "https://schema.org/rangeIncludes";
const RDFS_CLASS: &str = "http://www.w3.org/2000/01/rdf-schema#Class";
const OWL_CLASS: &str = "http://www.w3.org/2002/07/owl#Class";
const OWL_OBJECT_PROPERTY: &str = "http://www.w3.org/2002/07/owl#ObjectProperty";
const OWL_DATATYPE_PROPERTY: &str = "http://www.w3.org/2002/07/owl#DatatypeProperty";
const OWL_NAMED_INDIVIDUAL: &str = "http://www.w3.org/2002/07/owl#NamedIndividual";
#[allow(dead_code)] // Used for documentation, matching done via blank nodes
const OWL_RESTRICTION: &str = "http://www.w3.org/2002/07/owl#Restriction";
const OWL_ON_PROPERTY: &str = "http://www.w3.org/2002/07/owl#onProperty";
const OWL_SOME_VALUES_FROM: &str = "http://www.w3.org/2002/07/owl#someValuesFrom";
const OWL_UNION_OF: &str = "http://www.w3.org/2002/07/owl#unionOf";
const RDF_FIRST: &str = "http://www.w3.org/1999/02/22-rdf-syntax-ns#first";
const RDF_REST: &str = "http://www.w3.org/1999/02/22-rdf-syntax-ns#rest";
const RDF_NIL: &str = "http://www.w3.org/1999/02/22-rdf-syntax-ns#nil";
const DC_DESCRIPTION: &str = "http://purl.org/dc/elements/1.1/description";
const DC_TERMS_DESCRIPTION: &str = "http://purl.org/dc/terms/description";
const SKOS_PREF_LABEL: &str = "http://www.w3.org/2004/02/skos/core#prefLabel";

/// Check if language tag indicates English (or no tag, which defaults to English)
fn is_english_tag(lang_tag: &Option<String>) -> bool {
    lang_tag.is_none()
        || lang_tag.as_deref() == Some("en")
        || lang_tag
            .as_ref()
            .map(|t| t.starts_with("en-"))
            .unwrap_or(false)
}

/// Data property predicates to exclude from markdown content
const EXCLUDED_PREDICATES: &[&str] = &[
    RDF_TYPE,
    RDFS_LABEL,
    RDFS_COMMENT,
    RDFS_SUBCLASS_OF,
    SKOS_PREF_LABEL,
];

/// Parse an ontology file into OntologyData
pub fn parse_ontology(path: &Path) -> Result<OntologyData, String> {
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .ok_or_else(|| "Cannot determine file extension".to_string())?;

    let format = OntologyFormat::from_extension(ext)
        .ok_or_else(|| format!("Unsupported ontology format: .{}", ext))?;

    match format {
        OntologyFormat::JsonLd => parse_json_ld(path),
        rdf => {
            let collector = TripleCollector::new();
            read_triples(path, &rdf, &collector)?;
            Ok(collector.into_ontology_data())
        }
    }
}

/// The file's own address, which its relative IRIs resolve against. The path
/// is percent-encoded: a space or a `#` in a folder name is not valid in an
/// IRI, and the import failed on it (features.md > Importing an ontology).
fn base_iri(path: &Path) -> Result<oxiri::Iri<String>, String> {
    let absolute = path
        .canonicalize()
        .map_err(|e| format!("Failed to resolve {}: {}", path.display(), e))?;
    let url = url::Url::from_file_path(&absolute)
        .map_err(|()| format!("No file URL for {}", absolute.display()))?;
    oxiri::Iri::parse(url.to_string()).map_err(|e| format!("Invalid base IRI: {}", e))
}

/// Read the triples of a Turtle or RDF/XML file into a collector
fn read_triples(
    path: &Path,
    format: &OntologyFormat,
    collector: &TripleCollector,
) -> Result<(), String> {
    let file = fs::File::open(path).map_err(|e| format!("Failed to open file: {}", e))?;
    let reader = BufReader::new(file);
    let base = base_iri(path)?;
    let mut on_triple = |triple: Triple| {
        collector.process_triple(triple);
        Ok(()) as Result<(), std::io::Error>
    };
    match format {
        OntologyFormat::Turtle => TurtleParser::new(reader, Some(base))
            .parse_all(&mut on_triple)
            .map_err(|e| format!("Parse error: {}", e)),
        OntologyFormat::RdfXml => RdfXmlParser::new(reader, Some(base))
            .parse_all(&mut on_triple)
            .map_err(|e| format!("Parse error: {}", e)),
        OntologyFormat::JsonLd => Err("JSON-LD is not read as triples".to_string()),
    }
}

/// Collects triples and builds OntologyData
struct TripleCollector {
    subjects: RefCell<HashMap<String, SubjectData>>,
    object_properties: RefCell<Vec<ObjectProperty>>,
    classes: RefCell<HashMap<String, OntologyClass>>,
    subclass_relations: RefCell<Vec<SubclassRelation>>,
    /// OWL ObjectProperty definitions with domain/range
    property_definitions: RefCell<HashMap<String, PropertyDefinition>>,
    /// Blank nodes representing owl:Restriction - maps blank node ID to property IRI
    restriction_properties: RefCell<HashMap<String, String>>,
    /// Blank nodes representing owl:Restriction - maps blank node ID to someValuesFrom class IRI
    restriction_values: RefCell<HashMap<String, String>>,
    /// Class to blank node restriction mappings (class IRI -> restriction blank node IDs)
    class_restrictions: RefCell<HashMap<String, Vec<String>>>,
    /// Property to blank node domain mappings (for union domains)
    property_blank_domains: RefCell<HashMap<String, String>>,
    /// Blank node owl:unionOf mappings (blank node -> list node)
    union_of_lists: RefCell<HashMap<String, String>>,
    /// RDF list first elements (list node -> IRI)
    rdf_list_first: RefCell<HashMap<String, String>>,
    /// RDF list rest pointers (list node -> next list node or rdf:nil)
    rdf_list_rest: RefCell<HashMap<String, String>>,
}

/// Intermediate structure for collecting property definition info
#[derive(Default)]
struct PropertyDefinition {
    label: Option<String>,
    description: Option<String>,
    domains: Vec<String>,
    ranges: Vec<String>,
}

impl TripleCollector {
    fn new() -> Self {
        Self {
            subjects: RefCell::new(HashMap::new()),
            object_properties: RefCell::new(Vec::new()),
            classes: RefCell::new(HashMap::new()),
            subclass_relations: RefCell::new(Vec::new()),
            property_definitions: RefCell::new(HashMap::new()),
            restriction_properties: RefCell::new(HashMap::new()),
            restriction_values: RefCell::new(HashMap::new()),
            class_restrictions: RefCell::new(HashMap::new()),
            property_blank_domains: RefCell::new(HashMap::new()),
            union_of_lists: RefCell::new(HashMap::new()),
            rdf_list_first: RefCell::new(HashMap::new()),
            rdf_list_rest: RefCell::new(HashMap::new()),
        }
    }

    fn process_triple(&self, triple: Triple) {
        let predicate_iri = triple.predicate.iri.to_string();

        // Extract subject IRI and check if it's a blank node
        let (subject_iri, is_blank_subject) = match &triple.subject {
            Subject::NamedNode(NamedNode { iri }) => (iri.to_string(), false),
            Subject::BlankNode(bn) => (format!("_:{}", bn.id), true),
            _ => return,
        };

        match &triple.object {
            Term::NamedNode(NamedNode { iri: obj_iri }) => {
                self.process_named_node_object(
                    &subject_iri,
                    is_blank_subject,
                    &predicate_iri,
                    obj_iri,
                );
            }
            Term::Literal(lit) => {
                self.process_literal_object(&subject_iri, &predicate_iri, lit);
            }
            Term::BlankNode(bn) => {
                self.process_blank_node_object(&subject_iri, is_blank_subject, &predicate_iri, bn);
            }
            _ => {}
        }
    }

    /// Process triples where the object is a named node (IRI)
    fn process_named_node_object(
        &self,
        subject_iri: &str,
        is_blank_subject: bool,
        predicate_iri: &str,
        obj_iri: &str,
    ) {
        let obj_iri = obj_iri.to_string();

        // Handle blank node as subject (OWL restrictions, RDF lists)
        if is_blank_subject {
            if predicate_iri == OWL_ON_PROPERTY {
                self.restriction_properties
                    .borrow_mut()
                    .insert(subject_iri.to_string(), obj_iri.clone());
            }
            if predicate_iri == OWL_SOME_VALUES_FROM {
                self.restriction_values
                    .borrow_mut()
                    .insert(subject_iri.to_string(), obj_iri.clone());
            }
            if predicate_iri == RDF_FIRST {
                self.rdf_list_first
                    .borrow_mut()
                    .insert(subject_iri.to_string(), obj_iri.clone());
            }
            if predicate_iri == RDF_REST {
                self.rdf_list_rest
                    .borrow_mut()
                    .insert(subject_iri.to_string(), obj_iri);
            }
            return;
        }

        if predicate_iri == RDF_TYPE {
            let mut subjects = self.subjects.borrow_mut();
            let data = subjects.entry(subject_iri.to_string()).or_default();
            data.types.push(obj_iri.clone());

            // Track class definitions
            if obj_iri == OWL_CLASS || obj_iri == RDFS_CLASS {
                let mut classes = self.classes.borrow_mut();
                classes
                    .entry(subject_iri.to_string())
                    .or_insert_with(|| OntologyClass {
                        iri: subject_iri.to_string(),
                        label: None,
                        description: None,
                        restricted_properties: Vec::new(),
                    });
            }

            // Track property definitions
            if obj_iri == OWL_OBJECT_PROPERTY || obj_iri == OWL_DATATYPE_PROPERTY {
                self.property_definitions
                    .borrow_mut()
                    .entry(subject_iri.to_string())
                    .or_default();
            }
        } else if predicate_iri == RDFS_SUBCLASS_OF {
            self.subclass_relations.borrow_mut().push(SubclassRelation {
                subclass_iri: subject_iri.to_string(),
                superclass_iri: obj_iri,
            });
        } else if predicate_iri == RDFS_DOMAIN
            || predicate_iri == SCHEMA_DOMAIN_INCLUDES
            || predicate_iri == SCHEMA_DOMAIN_INCLUDES_HTTPS
        {
            let mut props = self.property_definitions.borrow_mut();
            props
                .entry(subject_iri.to_string())
                .or_default()
                .domains
                .push(obj_iri);
        } else if predicate_iri == RDFS_RANGE
            || predicate_iri == SCHEMA_RANGE_INCLUDES
            || predicate_iri == SCHEMA_RANGE_INCLUDES_HTTPS
        {
            let mut props = self.property_definitions.borrow_mut();
            props
                .entry(subject_iri.to_string())
                .or_default()
                .ranges
                .push(obj_iri);
        } else {
            // Object property usage
            self.object_properties.borrow_mut().push(ObjectProperty {
                subject_iri: subject_iri.to_string(),
                predicate_local_name: local_name(predicate_iri),
                object_iri: obj_iri,
            });
        }
    }

    /// Process triples where the object is a literal value
    fn process_literal_object(&self, subject_iri: &str, predicate_iri: &str, lit: &Literal) {
        let (value, lang_tag) = match lit {
            Literal::Simple { value } => (value.to_string(), None),
            Literal::LanguageTaggedString { value, language } => {
                (value.to_string(), Some(language.to_string()))
            }
            Literal::Typed { value, .. } => (value.to_string(), None),
        };

        let mut subjects = self.subjects.borrow_mut();
        let data = subjects.entry(subject_iri.to_string()).or_default();

        if predicate_iri == RDFS_LABEL || predicate_iri == SKOS_PREF_LABEL {
            // Prefer English labels
            let is_english = is_english_tag(&lang_tag);
            let current_is_english = is_english_tag(&data.label_lang);

            if data.label.is_none() || (is_english && !current_is_english) {
                data.label = Some(value.clone());
                data.label_lang = lang_tag.clone();
            }
        } else if predicate_iri == RDFS_COMMENT
            || predicate_iri == DC_DESCRIPTION
            || predicate_iri == DC_TERMS_DESCRIPTION
        {
            // Prefer English descriptions
            let desc_is_english = is_english_tag(&lang_tag);
            let current_desc_is_english = is_english_tag(&data.description_lang);

            if data.description.is_none() || (desc_is_english && !current_desc_is_english) {
                data.description = Some(value);
                data.description_lang = lang_tag.clone();
            }
        } else if !EXCLUDED_PREDICATES.contains(&predicate_iri) {
            data.data_properties
                .push((local_name(predicate_iri), value));
        }
    }

    /// Process triples where the object is a blank node
    fn process_blank_node_object(
        &self,
        subject_iri: &str,
        is_blank_subject: bool,
        predicate_iri: &str,
        bn: &rio_api::model::BlankNode,
    ) {
        let bn_id = format!("_:{}", bn.id);

        // rdfs:subClassOf pointing to owl:Restriction
        if predicate_iri == RDFS_SUBCLASS_OF && !is_blank_subject {
            self.class_restrictions
                .borrow_mut()
                .entry(subject_iri.to_string())
                .or_default()
                .push(bn_id.clone());
        }

        // rdfs:domain pointing to blank node (union class)
        if predicate_iri == RDFS_DOMAIN && !is_blank_subject {
            self.property_blank_domains
                .borrow_mut()
                .insert(subject_iri.to_string(), bn_id.clone());
        }

        // owl:unionOf from blank node to list
        if predicate_iri == OWL_UNION_OF && is_blank_subject {
            self.union_of_lists
                .borrow_mut()
                .insert(subject_iri.to_string(), bn_id.clone());
        }

        // rdf:rest pointing to another blank node (list continuation)
        if predicate_iri == RDF_REST && is_blank_subject {
            self.rdf_list_rest
                .borrow_mut()
                .insert(subject_iri.to_string(), bn_id);
        }
    }

    fn into_ontology_data(self) -> OntologyData {
        let subjects = self.subjects.into_inner();
        let mut classes = self.classes.into_inner();
        let mut prop_defs = self.property_definitions.into_inner();
        let restriction_properties = self.restriction_properties.into_inner();
        let restriction_values = self.restriction_values.into_inner();
        let class_restrictions = self.class_restrictions.into_inner();
        let mut object_properties = self.object_properties.into_inner();
        let property_blank_domains = self.property_blank_domains.into_inner();
        let union_of_lists = self.union_of_lists.into_inner();
        let rdf_list_first = self.rdf_list_first.into_inner();
        let rdf_list_rest = self.rdf_list_rest.into_inner();

        // Resolve union domains for properties
        for (prop_iri, blank_domain_id) in &property_blank_domains {
            // Check if this blank node has an owl:unionOf
            if let Some(list_id) = union_of_lists.get(blank_domain_id) {
                // Traverse the RDF list to get all union members
                let mut current = list_id.clone();
                let mut iterations = 0;
                while iterations < 100 {
                    // Safety limit
                    iterations += 1;
                    // Get the first element of the current list node
                    if let Some(class_iri) = rdf_list_first.get(&current) {
                        if let Some(prop) = prop_defs.get_mut(prop_iri) {
                            if !prop.domains.contains(class_iri) {
                                prop.domains.push(class_iri.clone());
                            }
                        }
                    }
                    // Move to rest of list
                    if let Some(rest_id) = rdf_list_rest.get(&current) {
                        if rest_id == RDF_NIL {
                            break;
                        }
                        current = rest_id.clone();
                    } else {
                        break;
                    }
                }
            }
        }

        // Connect class restrictions to their properties and create object property edges
        for (class_iri, restriction_ids) in &class_restrictions {
            if let Some(class) = classes.get_mut(class_iri) {
                for restriction_id in restriction_ids {
                    if let Some(prop_iri) = restriction_properties.get(restriction_id) {
                        if !class.restricted_properties.contains(prop_iri) {
                            class.restricted_properties.push(prop_iri.clone());
                        }

                        // If this restriction also has someValuesFrom, create an object property edge
                        if let Some(value_class_iri) = restriction_values.get(restriction_id) {
                            object_properties.push(ObjectProperty {
                                subject_iri: class_iri.clone(),
                                predicate_local_name: local_name(prop_iri),
                                object_iri: value_class_iri.clone(),
                            });
                        }
                    }
                }
            }
        }

        // A class's or property's label and description are those of its
        // subject, read once every triple is in. Turtle has no fixed triple
        // order, and copying them when the literal arrived lost every label
        // written before the type (features.md > Importing an ontology)
        for (iri, class) in classes.iter_mut() {
            if let Some(data) = subjects.get(iri) {
                class.label = data.label.clone().or(class.label.take());
                class.description = data.description.clone().or(class.description.take());
            }
        }
        for (iri, prop) in prop_defs.iter_mut() {
            if let Some(data) = subjects.get(iri) {
                prop.label = data.label.clone().or(prop.label.take());
                prop.description = data.description.clone().or(prop.description.take());
            }
        }

        // Convert subjects to individuals (excluding pure class definitions)
        let individuals: Vec<OntologyIndividual> = subjects
            .into_iter()
            .filter(|(_, data)| {
                // Include if it's a named individual or has a non-OWL/RDFS type
                data.types.iter().any(|t| {
                    t == OWL_NAMED_INDIVIDUAL
                        || (!t.starts_with("http://www.w3.org/2002/07/owl#")
                            && !t.starts_with("http://www.w3.org/2000/01/rdf-schema#")
                            && t != OWL_CLASS)
                })
            })
            .map(|(iri, data)| {
                let class_iri = data.types.iter().find(|t| {
                    t != &OWL_NAMED_INDIVIDUAL
                        && !t.starts_with("http://www.w3.org/2002/07/owl#")
                        && !t.starts_with("http://www.w3.org/2000/01/rdf-schema#")
                });

                OntologyIndividual {
                    iri: iri.clone(),
                    label: data.label,
                    class_iri: class_iri.cloned(),
                    data_properties: data.data_properties,
                    description: data.description,
                }
            })
            .collect();

        // Convert property definitions
        let property_definitions: Vec<OntologyProperty> = prop_defs
            .into_iter()
            .map(|(iri, def)| OntologyProperty {
                iri,
                label: def.label,
                description: def.description,
                domains: def.domains,
                ranges: def.ranges,
            })
            .collect();

        OntologyData {
            individuals,
            object_properties,
            classes: classes.into_values().collect(),
            subclass_relations: self.subclass_relations.into_inner(),
            property_definitions,
        }
    }
}

/// Intermediate data structure for collecting subject information
#[derive(Default)]
struct SubjectData {
    types: Vec<String>,
    label: Option<String>,
    /// Language tag of current label (e.g., "en", "zh") - None means no tag or English
    label_lang: Option<String>,
    description: Option<String>,
    /// Language tag of current description
    description_lang: Option<String>,
    data_properties: Vec<(String, String)>,
}

/// Parse JSON-LD format (basic support)
fn parse_json_ld(path: &Path) -> Result<OntologyData, String> {
    let content = fs::read_to_string(path).map_err(|e| format!("Failed to read file: {}", e))?;

    let json: serde_json::Value =
        serde_json::from_str(&content).map_err(|e| format!("Invalid JSON: {}", e))?;

    let mut individuals = Vec::new();
    let mut object_properties = Vec::new();
    let mut classes = Vec::new();

    // Handle @graph array or single object
    let items = if let Some(graph) = json.get("@graph").and_then(|g| g.as_array()) {
        graph.iter().collect::<Vec<_>>()
    } else if json.is_object() {
        vec![&json]
    } else {
        return Err("Invalid JSON-LD structure".to_string());
    };

    for item in items {
        let obj = match item.as_object() {
            Some(o) => o,
            None => continue,
        };

        let id = obj.get("@id").and_then(|v| v.as_str()).map(String::from);
        let id = match id {
            Some(i) => i,
            None => continue,
        };

        // Get type(s)
        let types: Vec<String> = match obj.get("@type") {
            Some(serde_json::Value::String(t)) => vec![t.clone()],
            Some(serde_json::Value::Array(arr)) => arr
                .iter()
                .filter_map(|v| v.as_str().map(String::from))
                .collect(),
            _ => Vec::new(),
        };

        // Check if it's a class
        if types.contains(&OWL_CLASS.to_string()) || types.contains(&"owl:Class".to_string()) {
            classes.push(OntologyClass {
                iri: id.clone(),
                label: get_json_label(obj),
                description: get_json_description(obj),
                restricted_properties: Vec::new(), // JSON-LD doesn't parse restrictions yet
            });
            continue;
        }

        // Collect data properties
        let mut data_props = Vec::new();
        for (key, value) in obj.iter() {
            if key.starts_with('@') {
                continue;
            }
            if key == "rdfs:label" || key == "label" || key == "rdfs:comment" {
                continue;
            }

            match value {
                serde_json::Value::String(s) => {
                    data_props.push((key.clone(), s.clone()));
                }
                serde_json::Value::Number(n) => {
                    data_props.push((key.clone(), n.to_string()));
                }
                serde_json::Value::Object(ref_obj) => {
                    // Object property reference
                    if let Some(ref_id) = ref_obj.get("@id").and_then(|v| v.as_str()) {
                        object_properties.push(ObjectProperty {
                            subject_iri: id.clone(),
                            predicate_local_name: local_name(key),
                            object_iri: ref_id.to_string(),
                        });
                    }
                }
                serde_json::Value::Array(arr) => {
                    for item in arr {
                        if let Some(ref_obj) = item.as_object() {
                            if let Some(ref_id) = ref_obj.get("@id").and_then(|v| v.as_str()) {
                                object_properties.push(ObjectProperty {
                                    subject_iri: id.clone(),
                                    predicate_local_name: local_name(key),
                                    object_iri: ref_id.to_string(),
                                });
                            }
                        }
                    }
                }
                _ => {}
            }
        }

        // Get class from types (first non-owl type)
        let class_iri = types.iter().find(|t| {
            !t.starts_with("http://www.w3.org/2002/07/owl#")
                && !t.starts_with("owl:")
                && *t != OWL_NAMED_INDIVIDUAL
        });

        individuals.push(OntologyIndividual {
            iri: id,
            label: get_json_label(obj),
            class_iri: class_iri.cloned(),
            data_properties: data_props,
            description: get_json_description(obj),
        });
    }

    Ok(OntologyData {
        individuals,
        object_properties,
        classes,
        subclass_relations: Vec::new(),
        property_definitions: Vec::new(), // TODO: Extract from JSON-LD
    })
}

fn get_json_label(obj: &serde_json::Map<String, serde_json::Value>) -> Option<String> {
    // Try various label properties
    for key in &["rdfs:label", "label", "name", "skos:prefLabel"] {
        if let Some(v) = obj.get(*key) {
            if let Some(s) = v.as_str() {
                return Some(s.to_string());
            }
            if let Some(arr) = v.as_array() {
                if let Some(first) = arr.first() {
                    if let Some(s) = first.as_str() {
                        return Some(s.to_string());
                    }
                    if let Some(obj) = first.as_object() {
                        if let Some(val) = obj.get("@value").and_then(|v| v.as_str()) {
                            return Some(val.to_string());
                        }
                    }
                }
            }
        }
    }
    None
}

fn get_json_description(obj: &serde_json::Map<String, serde_json::Value>) -> Option<String> {
    for key in &["rdfs:comment", "comment", "description", "dc:description"] {
        if let Some(v) = obj.get(*key) {
            if let Some(s) = v.as_str() {
                return Some(s.to_string());
            }
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    use tempfile::NamedTempFile;

    /// Turtle has no fixed triple order. A label or description that came
    /// before the `a owl:Class` or `a owl:ObjectProperty` triple was lost,
    /// and a class description was read only from rdfs:comment
    /// (features.md > Importing an ontology).
    #[test]
    fn keeps_labels_and_descriptions_written_before_the_type() {
        let ttl = r#"
@prefix ex: <http://example.org/> .
@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix owl: <http://www.w3.org/2002/07/owl#> .
@prefix dcterms: <http://purl.org/dc/terms/> .

ex:Person rdfs:label "Person" ;
    dcterms:description "A human being." ;
    a owl:Class .

ex:knows rdfs:label "knows" ;
    rdfs:comment "Acquaintance." ;
    a owl:ObjectProperty .
"#;
        let mut file = NamedTempFile::with_suffix(".ttl").unwrap();
        file.write_all(ttl.as_bytes()).unwrap();

        let result = parse_ontology(file.path()).unwrap();

        let person = result
            .classes
            .iter()
            .find(|c| c.iri.ends_with("Person"))
            .unwrap();
        assert_eq!(person.label.as_deref(), Some("Person"));
        assert_eq!(person.description.as_deref(), Some("A human being."));
        let knows = result
            .property_definitions
            .iter()
            .find(|p| p.iri.ends_with("knows"))
            .unwrap();
        assert_eq!(knows.label.as_deref(), Some("knows"));
        assert_eq!(knows.description.as_deref(), Some("Acquaintance."));
    }

    #[test]
    fn test_parse_turtle() {
        let ttl = r#"
@prefix ex: <http://example.org/> .
@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
@prefix owl: <http://www.w3.org/2002/07/owl#> .

ex:Person a owl:Class ;
    rdfs:label "Person" .

ex:john a ex:Person ;
    rdfs:label "John Doe" ;
    ex:age "42" ;
    ex:knows ex:jane .

ex:jane a ex:Person ;
    rdfs:label "Jane Smith" .
"#;

        let mut file = NamedTempFile::with_suffix(".ttl").unwrap();
        file.write_all(ttl.as_bytes()).unwrap();

        let result = parse_ontology(file.path()).unwrap();

        assert_eq!(result.individuals.len(), 2);
        assert_eq!(result.classes.len(), 1);

        let john = result
            .individuals
            .iter()
            .find(|i| i.label.as_deref() == Some("John Doe"))
            .unwrap();
        assert!(john.iri.contains("john"));
        assert_eq!(john.data_properties.len(), 1);
        assert_eq!(
            john.data_properties[0],
            ("age".to_string(), "42".to_string())
        );
    }

    /// A file's own address is the base its relative IRIs resolve against.
    /// Built from the path without percent-encoding, a folder name with a
    /// space or a `#` gave an invalid IRI and the import failed
    /// (features.md > Importing an ontology).
    #[test]
    fn parses_a_file_in_a_folder_whose_name_has_a_space_or_hash() {
        let dir = tempfile::tempdir().unwrap();
        let folder = dir.path().join("My Ontologies #2");
        std::fs::create_dir_all(&folder).unwrap();
        let ttl = folder.join("local.ttl");
        std::fs::write(
            &ttl,
            "@prefix owl: <http://www.w3.org/2002/07/owl#> .\n<#Sample> a owl:Class .\n",
        )
        .unwrap();
        let owl = folder.join("local.owl");
        std::fs::write(
            &owl,
            r##"<?xml version="1.0"?>
<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"
         xmlns:owl="http://www.w3.org/2002/07/owl#">
  <owl:Class rdf:about="#Sample"/>
</rdf:RDF>
"##,
        )
        .unwrap();

        for path in [&ttl, &owl] {
            let result = parse_ontology(path).unwrap();
            let iri = &result.classes[0].iri;
            assert!(iri.starts_with("file://"), "{iri}");
            assert!(iri.contains("My%20Ontologies%20%232/local."), "{iri}");
            assert!(iri.ends_with("#Sample"), "{iri}");
        }
    }

    /// An .owl file in RDF/XML, the format most published ontologies use
    #[test]
    fn test_parse_rdf_xml() {
        let owl = r#"<?xml version="1.0"?>
<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"
         xmlns:rdfs="http://www.w3.org/2000/01/rdf-schema#"
         xmlns:owl="http://www.w3.org/2002/07/owl#">
  <owl:Class rdf:about="http://example.org/Study">
    <rdfs:label>Study</rdfs:label>
  </owl:Class>
  <owl:Class rdf:about="http://example.org/FieldStudy">
    <rdfs:label>Field study</rdfs:label>
    <rdfs:subClassOf rdf:resource="http://example.org/Study"/>
  </owl:Class>
  <owl:Class rdf:about="http://example.org/Site"/>
  <owl:ObjectProperty rdf:about="http://example.org/hasSite">
    <rdfs:domain rdf:resource="http://example.org/FieldStudy"/>
    <rdfs:range rdf:resource="http://example.org/Site"/>
  </owl:ObjectProperty>
  <owl:NamedIndividual rdf:about="http://example.org/trial1">
    <rdf:type rdf:resource="http://example.org/FieldStudy"/>
    <rdfs:label>Trial 1</rdfs:label>
  </owl:NamedIndividual>
</rdf:RDF>
"#;
        let mut file = NamedTempFile::with_suffix(".owl").unwrap();
        file.write_all(owl.as_bytes()).unwrap();

        let result = parse_ontology(file.path()).unwrap();

        let mut classes: Vec<&str> = result.classes.iter().map(|c| c.iri.as_str()).collect();
        classes.sort();
        assert_eq!(
            classes,
            [
                "http://example.org/FieldStudy",
                "http://example.org/Site",
                "http://example.org/Study"
            ]
        );
        let field = result
            .classes
            .iter()
            .find(|c| c.iri.ends_with("FieldStudy"))
            .unwrap();
        assert_eq!(field.label.as_deref(), Some("Field study"));
        assert!(result
            .subclass_relations
            .iter()
            .any(|r| r.subclass_iri == "http://example.org/FieldStudy"
                && r.superclass_iri == "http://example.org/Study"));
        let has_site = result
            .property_definitions
            .iter()
            .find(|p| p.iri == "http://example.org/hasSite")
            .unwrap();
        assert_eq!(has_site.domains, ["http://example.org/FieldStudy"]);
        assert_eq!(has_site.ranges, ["http://example.org/Site"]);
        assert_eq!(result.individuals.len(), 1);
        assert_eq!(result.individuals[0].label.as_deref(), Some("Trial 1"));
        assert_eq!(
            result.individuals[0].class_iri.as_deref(),
            Some("http://example.org/FieldStudy")
        );
    }
}
