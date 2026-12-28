import { TestBed } from '@angular/core/testing';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { RdfStoreService } from '@awg-graph/graph-visualizer/rdf-store/rdf-store.service';

import { expectSpyCall, expectToBe, expectToEqual } from './expect-helper';
import {
    createMockRdfstore,
    createRdfStoreNode,
    createRdfStoreToken,
    RDFSTORE_INTEGRATION_TIMEOUT_MS,
    spyOnRdfstoreImport,
} from './rdfstore-helper';

describe('rdfstore-helper', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    describe('#spyOnRdfstoreImport()', () => {
        it('... should have a method `spyOnRdfstoreImport`', () => {
            expect(spyOnRdfstoreImport).toBeDefined();
        });

        it('... should let the service import the given rdfstore', async () => {
            const service = TestBed.inject(RdfStoreService);
            const { rdfstore } = createMockRdfstore();

            const importSpy = spyOnRdfstoreImport(service, rdfstore);

            expectToBe(await service['_importRdfstore'](), rdfstore);
            expectSpyCall(importSpy, 1);
        });
    });

    describe('RDFSTORE_INTEGRATION_TIMEOUT_MS', () => {
        it('... should hold a timeout of 10 seconds', () => {
            expectToBe(RDFSTORE_INTEGRATION_TIMEOUT_MS, 10_000);
        });
    });

    describe('#createMockRdfstore()', () => {
        it('... should have a method `createMockRdfstore`', () => {
            expect(createMockRdfstore).toBeDefined();
        });

        it('... should resolve `create` with the mocked store', async () => {
            const { rdfstore, store } = createMockRdfstore();

            const createdStore = await rdfstore.promises.create();

            expectToBe(createdStore, store);
        });

        it('... should resolve `load` with one loaded triple and `execute` with the given response', async () => {
            const response = { triples: [] };
            const { store } = createMockRdfstore({ response });

            const size = await store.promises.load('text/turtle', '');
            const result = await store.promises.execute<typeof response>('SELECT * WHERE { ?s ?p ?o }');

            expectToBe(size, 1);
            expectToBe(result, response);
        });

        it('... should reject with the given errors', async () => {
            const createError = new Error('create');
            const loadError = new Error('load');
            const executeError = 'execute';
            const { rdfstore, store } = createMockRdfstore({ createError, loadError, executeError });

            await expect(rdfstore.promises.create()).rejects.toBe(createError);
            await expect(store.promises.load('text/turtle', '')).rejects.toBe(loadError);
            await expect(store.promises.execute('')).rejects.toBe(executeError);
        });

        it('... should provide spies for all methods', () => {
            const { rdfstore, store } = createMockRdfstore();

            expectToBe(vi.isMockFunction(rdfstore.promises.create), true);
            expectToBe(vi.isMockFunction(store.promises.load), true);
            expectToBe(vi.isMockFunction(store.promises.execute), true);
        });
    });

    describe('#createRdfStoreNode()', () => {
        it('... should have a method `createRdfStoreNode`', () => {
            expect(createRdfStoreNode).toBeDefined();
        });

        it('... should create a node with interface name and nominal value', () => {
            const rdfStoreNode = createRdfStoreNode('NamedNode', 'http://example.org/a');

            expectToEqual(rdfStoreNode, {
                interfaceName: 'NamedNode',
                nominalValue: 'http://example.org/a',
            });
        });

        it('... should require the `bnodeId` of a blank node', () => {
            // @ts-expect-error -- rdfstore always sets the bnodeId of blank nodes
            const rdfStoreNode = createRdfStoreNode('BlankNode', '_:1');

            expectToBe(rdfStoreNode.nominalValue, '_:1');
        });

        it('... should add the given extra properties', () => {
            const rdfStoreNode = createRdfStoreNode('Literal', 'x', { language: 'de' });

            expectToEqual(rdfStoreNode, {
                interfaceName: 'Literal',
                nominalValue: 'x',
                language: 'de',
            });
        });
    });

    describe('#createRdfStoreToken()', () => {
        it('... should have a method `createRdfStoreToken`', () => {
            expect(createRdfStoreToken).toBeDefined();
        });

        it('... should create a token with type and value', () => {
            const rdfStoreToken = createRdfStoreToken('uri', 'http://example.org/a');

            expectToEqual(rdfStoreToken, {
                token: 'uri',
                value: 'http://example.org/a',
            });
        });

        it('... should add the given extra properties', () => {
            const rdfStoreToken = createRdfStoreToken('literal', '5', {
                type: 'http://www.w3.org/2001/XMLSchema#integer',
            });

            expectToEqual(rdfStoreToken, {
                token: 'literal',
                value: '5',
                type: 'http://www.w3.org/2001/XMLSchema#integer',
            });
        });
    });
});
