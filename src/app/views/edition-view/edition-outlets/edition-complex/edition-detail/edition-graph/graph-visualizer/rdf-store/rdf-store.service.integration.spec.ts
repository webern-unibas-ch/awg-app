import { TestBed } from '@angular/core/testing';

import { beforeEach, describe, expect, it } from 'vitest';

import type { Literal, Quad, Term } from '@rdfjs/types';
import { DataFactory, Parser } from 'n3';

import { expectToBe, expectToEqual, getEntryAt, getItemAt } from '@testing/expect-helper';
import { RDFSTORE_INTEGRATION_TIMEOUT_MS, spyOnRdfstoreImport } from '@testing/rdfstore-helper';

import { RdfStoreService } from './rdf-store.service';

const { literal, namedNode } = DataFactory;

const EX = 'http://example.org/';
const XSD_INTEGER = 'http://www.w3.org/2001/XMLSchema#integer';
const LARGE_TRIPLE_COUNT = 5_000;

/**
 * Constant: INVALID_QUERY.
 *
 * It keeps a query with a syntax error (misspelled SELECT).
 */
const INVALID_QUERY = 'SELEC ?s WHERE { ?s ?p ?o }';

/**
 * Constant: EXPECTED_SYNTAX_ERROR.
 *
 * It keeps the expected error of the service for the invalid query:
 * the name of the engine error and the message with the location of the service.
 */
const EXPECTED_SYNTAX_ERROR = {
    name: 'SyntaxError',
    message: expect.stringMatching(/^\[RdfStoreService\] Expected/),
};

const PREFIXES = [
    `PREFIX ex: <${EX}>`,
    'PREFIX rdf: <http://www.w3.org/1999/02/22-rdf-syntax-ns#>',
    'PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#>',
].join('\n');

/**
 * Constant: TURTLE.
 *
 * It keeps a small turtle dataset with all term types the adapter has to convert:
 * named nodes, a blank node, a language literal, an integer literal and a plain literal.
 */
const TURTLE = `
@prefix ex: <${EX}> .
@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .

ex:a a ex:Class ;
    rdfs:label "A"@de ;
    ex:count 5 ;
    ex:knows _:b .

_:b a ex:Class ;
    ex:name "B" .

ex:c a ex:Other .
`;

/**
 * Constant: TURTLE_QUADS.
 *
 * It keeps the quads of the TURTLE dataset as parsed by n3 (the expected result of the store).
 */
const TURTLE_QUADS = new Parser().parse(TURTLE);

/**
 * Helper function: termKey.
 *
 * It creates a comparable key of a term; blank nodes are neutralized,
 * because the n3 parser and rdfstore assign different blank node ids.
 */
const termKey = (term: Term): string =>
    term.termType === 'BlankNode' ? '_:' : `${term.termType}|${JSON.stringify(term)}`;

/**
 * Helper function: quadKeys.
 *
 * It creates the sorted comparable keys of the given quads.
 */
const quadKeys = (quads: readonly Quad[]): string[] =>
    quads.map(quad => [quad.subject, quad.predicate, quad.object].map(termKey).join(' ')).sort();

describe(
    'RdfStoreService (integration: contract with the rdfstore engine) (DONE)',
    { timeout: RDFSTORE_INTEGRATION_TIMEOUT_MS },
    () => {
        let service: RdfStoreService;

        beforeEach(() => {
            TestBed.configureTestingModule({});
            service = TestBed.inject(RdfStoreService);
        });

        describe('#_importRdfstore()', () => {
            it('... should import the rdfstore module with a `promises.create` function', async () => {
                const rdfstore = await service['_importRdfstore']();

                expectToBe(typeof rdfstore.promises.create, 'function');
            });
        });

        describe('#construct()', () => {
            it('... should construct an empty array for a query without matches', async () => {
                const quads = await service.construct(TURTLE, `${PREFIXES}\nCONSTRUCT WHERE { ?s ex:missing ?o }`);

                expectToEqual(quads, []);
            });

            it('... should construct the same quads as parsed by n3 from the turtle data', async () => {
                const quads = await service.construct(TURTLE, 'CONSTRUCT WHERE { ?s ?p ?o }');

                expectToEqual(quadKeys(quads), quadKeys(TURTLE_QUADS));
            });

            it('... should keep the identity of a blank node across quads', async () => {
                const query = `${PREFIXES}\nCONSTRUCT WHERE { ex:a ex:knows ?b . ?b ex:name ?n }`;

                const quads = await service.construct(TURTLE, query);

                const knowsQuad = quads.find(quad => quad.predicate.value === `${EX}knows`);
                const nameQuad = quads.find(quad => quad.predicate.value === `${EX}name`);
                expectToBe(knowsQuad?.object.termType, 'BlankNode');
                expectToBe(knowsQuad?.object.equals(nameQuad?.subject ?? null), true);
            });
        });

        describe('#select()', () => {
            it('... should return the variables and omit unbound variables (OPTIONAL)', async () => {
                const query = `${PREFIXES}\nSELECT ?s ?label WHERE { ?s a ex:Class OPTIONAL { ?s rdfs:label ?label } }`;

                const { variables, bindings } = await service.select(TURTLE, query);

                expectToEqual(variables, ['s', 'label']);
                expectToBe(bindings.length, 2);

                const namedBindings = bindings.filter(binding => getEntryAt(binding, 's').termType === 'NamedNode');
                const blankBindings = bindings.filter(binding => getEntryAt(binding, 's').termType === 'BlankNode');
                const firstNamedBinding = getItemAt(namedBindings, 0);
                const firstBlankBinding = getItemAt(blankBindings, 0);
                const namedSubject = getEntryAt(firstNamedBinding, 's');
                const namedLabel = getEntryAt(firstNamedBinding, 'label');

                expectToBe(namedSubject.equals(namedNode(`${EX}a`)), true);
                expectToBe(namedLabel.equals(literal('A', 'de')), true);
                expectToEqual(Object.keys(firstBlankBinding), ['s']);
            });

            it('... should return the variables of all branches of a UNION', async () => {
                const query = `${PREFIXES}\nSELECT * WHERE { { ?a rdfs:label ?label } UNION { ?b ex:name ?name } }`;

                const { variables, bindings } = await service.select(TURTLE, query);
                const sortedVariables = [...variables].sort();
                const boundVariables = bindings.map(binding => Object.keys(binding).sort().join(' ')).sort();

                expectToEqual(sortedVariables, ['a', 'b', 'label', 'name']);
                expectToEqual(boundVariables, ['a label', 'b name']);
            });

            it('... should convert typed and plain literals', async () => {
                const query = `${PREFIXES}\nSELECT ?count ?name WHERE { ex:a ex:count ?count ; ex:knows ?b . ?b ex:name ?name }`;

                const { bindings } = await service.select(TURTLE, query);
                const firstBinding = getItemAt(bindings, 0);
                const countTerm = getEntryAt(firstBinding, 'count');
                const nameTerm = getEntryAt(firstBinding, 'name');

                expectToBe(countTerm.equals(literal('5', namedNode(XSD_INTEGER))), true);
                expectToBe(nameTerm.equals(literal('B')), true);
            });

            it('... should count grouped results as integer literals (COUNT with GROUP BY)', async () => {
                const query = `${PREFIXES}\nSELECT ?class (COUNT(?s) AS ?count) WHERE { ?s a ?class } GROUP BY ?class`;

                const { variables, bindings } = await service.select(TURTLE, query);

                expectToEqual(variables, ['class', 'count']);

                const countEntries = bindings.map(binding => {
                    const classTerm = getEntryAt(binding, 'class');
                    const countTerm = getEntryAt(binding, 'count') as Literal;

                    return [classTerm.value, countTerm] as const;
                });
                const counts = Object.fromEntries(countEntries);
                const classCount = getEntryAt(counts, `${EX}Class`);
                const otherCount = getEntryAt(counts, `${EX}Other`);

                expectToBe(classCount.value, '2');
                expectToBe(otherCount.value, '1');
                expectToBe(classCount.datatype.value, XSD_INTEGER);
            });

            it('... should count all results as an integer literal (COUNT without GROUP BY)', async () => {
                const { variables, bindings } = await service.select(
                    TURTLE,
                    'SELECT (COUNT(?s) AS ?n) WHERE { ?s ?p ?o }'
                );

                expectToEqual(variables, ['n']);
                expectToBe(bindings.length, 1);

                const firstBinding = getItemAt(bindings, 0);
                const count = getEntryAt(firstBinding, 'n') as Literal;

                expectToBe(count.value, String(TURTLE_QUADS.length));
                expectToBe(count.datatype.value, XSD_INTEGER);
            });

            it('... should select all triples of a dataset with many triples', async () => {
                const statements = Array.from(
                    { length: LARGE_TRIPLE_COUNT },
                    (_, i) => `ex:s${i} ex:p${i % 10} "v${i}" .`
                );
                const turtle = [`@prefix ex: <${EX}> .`, ...statements].join('\n');
                const query = `${PREFIXES}\nSELECT ?s ?o WHERE { ?s ex:p3 ?o }`;

                const { bindings } = await service.select(turtle, query);

                expectToBe(bindings.length, LARGE_TRIPLE_COUNT / 10);
            });

            it('... should reject a query with a syntax error with the name of the engine error', async () => {
                await expect(service.select(TURTLE, INVALID_QUERY)).rejects.toMatchObject(EXPECTED_SYNTAX_ERROR);
            });
        });

        /*
         * The test runners resolve `rdfstore` to the node build (jsdom) or the browser bundle (Chromium),
         * so this block uses the browser bundle explicitly, as shipped with the app.
         */
        describe('... with the browser bundle (dist/rdfstore.mjs)', () => {
            beforeEach(async () => {
                spyOnRdfstoreImport(service, await import('rdfstore/dist/rdfstore.mjs'));
            });

            it('... should construct the same quads as parsed by n3 from the turtle data', async () => {
                const quads = await service.construct(TURTLE, 'CONSTRUCT WHERE { ?s ?p ?o }');

                expectToEqual(quadKeys(quads), quadKeys(TURTLE_QUADS));
            });

            it('... should count all results as an integer literal (COUNT without GROUP BY)', async () => {
                const { bindings } = await service.select(TURTLE, 'SELECT (COUNT(?s) AS ?n) WHERE { ?s ?p ?o }');

                const firstBinding = getItemAt(bindings, 0);
                const count = getEntryAt(firstBinding, 'n') as Literal;

                expectToBe(count.value, String(TURTLE_QUADS.length));
                expectToBe(count.datatype.value, XSD_INTEGER);
            });

            it('... should reject a query with a syntax error with the name of the engine error', async () => {
                await expect(service.select(TURTLE, INVALID_QUERY)).rejects.toMatchObject(EXPECTED_SYNTAX_ERROR);
            });
        });
    }
);
