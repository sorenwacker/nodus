//! Imports of published ontologies, checked against the class counts their
//! READMEs give. The files are not in the repository, so these tests are
//! ignored and run by hand: `NODUS_ONTOLOGY_DIR=<folder> cargo test
//! real_ontologies -- --ignored`, where the folder holds `PPEO/PPEO.owl`,
//! `PROV-O/prov-o.ttl`, `OESO/oeso.owl`, `OBI/obi.owl` and the `SOSA-SSN` and
//! `OBOE` folders. Run without the folder they fail rather than pass, so a
//! run that checked nothing cannot look like one that passed. What every
//! build must check is covered by the fixtures in parser.rs and
//! transformer.rs.

use super::parser::parse_ontology;
use super::transformer::{transform_to_nodus, TransformOptions};
use super::types::OntologyData;
use std::collections::HashSet;
use std::path::PathBuf;

/// `relative` inside the folder named by NODUS_ONTOLOGY_DIR.
fn ontology(relative: &str) -> PathBuf {
    let dir = std::env::var("NODUS_ONTOLOGY_DIR")
        .expect("set NODUS_ONTOLOGY_DIR to the folder of ontologies (see the module comment)");
    let path = PathBuf::from(dir).join(relative);
    assert!(path.exists(), "{} does not exist", path.display());
    path
}

/// The classes of every file with `extension` in `folder`, each IRI once.
fn classes_in(folder: &str, extension: &str) -> usize {
    let mut iris = HashSet::new();
    for entry in std::fs::read_dir(ontology(folder)).expect("folder") {
        let path = entry.expect("entry").path();
        if path.extension().is_some_and(|e| e == extension) {
            let data = parse_ontology(&path).expect("parse");
            iris.extend(data.classes.into_iter().map(|c| c.iri));
        }
    }
    iris.len()
}

fn parsed(relative: &str) -> OntologyData {
    parse_ontology(&ontology(relative)).expect("parse")
}

#[test]
#[ignore]
fn ppeo_has_its_31_classes() {
    assert_eq!(parsed("PPEO/PPEO.owl").classes.len(), 31);
}

#[test]
#[ignore]
fn prov_o_has_its_classes() {
    let classes = parsed("PROV-O/prov-o.ttl").classes.len();
    assert!(classes >= 20, "README gives 21, got {classes}");
}

#[test]
#[ignore]
fn oeso_has_its_classes() {
    let classes = parsed("OESO/oeso.owl").classes.len();
    assert!(classes >= 100, "README gives 120, got {classes}");
}

#[test]
#[ignore]
fn sosa_and_ssn_together_have_their_classes() {
    let classes = classes_in("SOSA-SSN", "ttl");
    assert!(classes >= 19, "README gives 19, got {classes}");
}

#[test]
#[ignore]
fn oboe_has_its_classes() {
    let classes = classes_in("OBOE", "owl");
    assert!(classes >= 250, "README gives 291, got {classes}");
}

#[test]
#[ignore]
fn obi_has_its_classes() {
    let classes = parsed("OBI/obi.owl").classes.len();
    assert!(classes >= 5000, "README gives 5074, got {classes}");
}

#[test]
#[ignore]
fn ppeo_becomes_class_nodes_individual_nodes_or_both() {
    let data = parsed("PPEO/PPEO.owl");
    let nodes = |create_class_nodes, create_individual_nodes| {
        transform_to_nodus(
            &data,
            &TransformOptions {
                create_class_nodes,
                create_individual_nodes,
                ..Default::default()
            },
        )
        .nodes
        .len()
    };
    assert_eq!(nodes(true, false), 31);
    assert_eq!(nodes(true, true), 42);
    assert_eq!(nodes(false, true), 11);
}
