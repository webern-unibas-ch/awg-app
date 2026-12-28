import type { BindingValue, BlankNode, Literal, NamedNode, SelectResult, StorePromises } from 'rdfstore';

import { SparqlBinding } from '../models/rdf.model';

/**
 * The RdfStoreModule interface.
 *
 * It represents the part of the rdfstore module (imported on first use by the RdfStoreService)
 * that the service uses: the promise API to create a store.
 * Only the {@link RdfStoreService} may use it.
 */
export interface RdfStoreModule {
    /**
     * The promise API of the rdfstore module.
     */
    readonly promises: {
        /**
         * It creates a new in-memory store.
         */
        create(): Promise<RdfStore>;
    };
}

/**
 * The RdfStore interface.
 *
 * It represents the part of an in-memory store of rdfstore that the service uses:
 * the promise API to load triples and execute queries.
 */
export interface RdfStore {
    /**
     * The promise API of the store.
     */
    readonly promises: Pick<StorePromises, 'load' | 'execute'>;
}

/**
 * The RdfStoreNode type.
 *
 * It represents an RDF node of a CONSTRUCT response of rdfstore
 * (the data of the rdfstore terms that the service reads).
 */
export type RdfStoreNode =
    | Pick<NamedNode, 'interfaceName' | 'nominalValue'>
    | Pick<BlankNode, 'interfaceName' | 'nominalValue' | 'bnodeId'>
    | Pick<Literal, 'interfaceName' | 'nominalValue' | 'language' | 'datatype'>;

/**
 * The RdfStoreTriple interface.
 *
 * It represents a triple of a CONSTRUCT response of rdfstore.
 */
export interface RdfStoreTriple {
    /**
     * The subject of the triple.
     */
    subject: RdfStoreNode;

    /**
     * The predicate of the triple.
     */
    predicate: RdfStoreNode;

    /**
     * The object of the triple.
     */
    object: RdfStoreNode;
}

/**
 * The RdfStoreConstructResponse interface.
 *
 * It represents the CONSTRUCT response (a graph) of rdfstore.
 */
export interface RdfStoreConstructResponse {
    /**
     * The constructed triples.
     */
    triples: RdfStoreTriple[];
}

/**
 * The RdfStoreToken type.
 *
 * It represents a bound value of a SELECT response of rdfstore.
 */
export type RdfStoreToken = BindingValue;

/**
 * The RdfStoreSelectResponse type.
 *
 * It represents the SELECT response of rdfstore:
 * one row per solution, with `null` for unbound variables.
 */
export type RdfStoreSelectResponse = SelectResult;

/**
 * The RdfStoreSelectResult interface.
 *
 * It represents the converted result of a SELECT query
 * (the output of the {@link RdfStoreService}, with RDF/JS terms).
 */
export interface RdfStoreSelectResult {
    /**
     * The variable names of the solutions.
     */
    readonly variables: readonly string[];

    /**
     * The solutions of the query (without unbound variables).
     */
    readonly bindings: readonly SparqlBinding[];
}
