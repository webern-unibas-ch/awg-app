import { MockInstance, vi } from 'vitest';

import {
    RdfStore,
    RdfStoreModule,
    RdfStoreNode,
    RdfStoreToken,
} from '@awg-graph/graph-visualizer/rdf-store/rdf-store.model';
import { RdfStoreService } from '@awg-graph/graph-visualizer/rdf-store/rdf-store.service';

/**
 * Number constant: RDFSTORE_INTEGRATION_TIMEOUT_MS.
 *
 * It keeps the timeout for integration tests with the real rdfstore.
 * It is far above the expected run time, but low enough to catch a slow `nextTick` polyfill
 * (the browser clamps nested `setTimeout` calls, see `src/polyfills.ts`).
 */
export const RDFSTORE_INTEGRATION_TIMEOUT_MS = 10_000;

/**
 * The RdfStoreNodeExtra type.
 *
 * It holds the further properties of an rdfstore node of the given type (besides type and value),
 * required as in rdfstore (e.g. the bnodeId of blank nodes).
 */
export type RdfStoreNodeExtra<T extends RdfStoreNode['interfaceName']> = Omit<
    Extract<RdfStoreNode, { interfaceName: T }>,
    'interfaceName' | 'nominalValue'
>;

/**
 * The RdfStoreNodeExtraArgs type.
 *
 * It holds the extra argument of `createRdfStoreNode`: optional if the node type has no required properties.
 */
type RdfStoreNodeExtraArgs<T extends RdfStoreNode['interfaceName']> =
    object extends RdfStoreNodeExtra<T> ? [extra?: RdfStoreNodeExtra<T>] : [extra: RdfStoreNodeExtra<T>];

/**
 * The MockRdfstoreOptions interface.
 *
 * It configures the promises of a mocked rdfstore.
 */
export interface MockRdfstoreOptions {
    /**
     * The error that `create` rejects with.
     */
    createError?: unknown;

    /**
     * The error that `load` rejects with.
     */
    loadError?: unknown;

    /**
     * The error that `execute` rejects with.
     */
    executeError?: unknown;

    /**
     * The raw response that `execute` resolves with.
     */
    response?: unknown;
}

/**
 * Helper function: settle.
 *
 * It creates a promise that rejects with the given error, if any, or resolves with the given value.
 *
 * @param {unknown} error The given error (undefined or null for none).
 * @param {T} value The given value.
 * @returns {Promise<T>} The promise.
 */
function settle<T>(error: unknown, value: T): Promise<T> {
    // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- the mocks also reject with non-Error values to test the fallback messages
    return error == null ? Promise.resolve(value) : Promise.reject(error);
}

/**
 * Helper function: spyOnRdfstoreImport.
 *
 * It spies on the import of the rdfstore module in the given RdfStoreService
 * and resolves it with the given rdfstore (e.g. a mocked one), if any.
 *
 * @param {RdfStoreService} service The given service.
 * @param {RdfStoreModule} [rdfstore] The optional rdfstore that the import resolves with.
 * @returns {MockInstance<() => Promise<RdfStoreModule>>} The spy on the import.
 */
export function spyOnRdfstoreImport(
    service: RdfStoreService,
    rdfstore?: RdfStoreModule
): MockInstance<() => Promise<RdfStoreModule>> {
    const serviceWithImport = service as unknown as { _importRdfstore: () => Promise<RdfStoreModule> };
    const importSpy = vi.spyOn(serviceWithImport, '_importRdfstore');
    return rdfstore ? importSpy.mockResolvedValue(rdfstore) : importSpy;
}

/**
 * Helper function: createMockRdfstore.
 *
 * It creates a mocked rdfstore with a store that answers with the given raw response.
 * All methods are spies.
 *
 * @param {MockRdfstoreOptions} [options] The optional options.
 * @returns {{ rdfstore: RdfStoreModule; store: RdfStore }} The mocked rdfstore and its store.
 */
export function createMockRdfstore(options: MockRdfstoreOptions = {}): { rdfstore: RdfStoreModule; store: RdfStore } {
    const store: RdfStore = {
        promises: {
            load: vi.fn(() => settle(options.loadError, 1)),
            execute: vi.fn(() => settle(options.executeError, options.response)) as RdfStore['promises']['execute'],
        },
    };
    const rdfstore: RdfStoreModule = {
        promises: {
            create: vi.fn(() => settle(options.createError, store)),
        },
    };
    return { rdfstore, store };
}

/**
 * Helper function: createRdfStoreNode.
 *
 * It creates a node of a CONSTRUCT response of rdfstore.
 *
 * @param {T} interfaceName The type of the node.
 * @param {string} nominalValue The value of the node.
 * @param {RdfStoreNodeExtra<T>} [extra] Further properties of the type (bnodeId required; language, datatype optional).
 * @returns {Extract<RdfStoreNode, { interfaceName: T }>} The node.
 */
export function createRdfStoreNode<T extends RdfStoreNode['interfaceName']>(
    interfaceName: T,
    nominalValue: string,
    ...[extra]: RdfStoreNodeExtraArgs<T>
): Extract<RdfStoreNode, { interfaceName: T }> {
    return { interfaceName, nominalValue, ...extra } as Extract<RdfStoreNode, { interfaceName: T }>;
}

/**
 * Helper function: createRdfStoreToken.
 *
 * It creates a token (bound value) of a SELECT response of rdfstore.
 *
 * @param {RdfStoreToken['token']} type The type of the token.
 * @param {string} value The value of the token.
 * @param {{ lang?: string; type?: string }} [extra] Optional further properties of literals (lang, type).
 * @returns {RdfStoreToken} The token.
 */
export function createRdfStoreToken(
    type: RdfStoreToken['token'],
    value: string,
    extra: { lang?: string; type?: string } = {}
): RdfStoreToken {
    return { token: type, value, ...extra };
}
