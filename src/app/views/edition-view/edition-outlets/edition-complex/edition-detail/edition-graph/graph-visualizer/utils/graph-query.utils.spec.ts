import { beforeEach, describe, expect, it } from 'vitest';

import { expectToBe, expectToEqual, getItemAt } from '@testing/expect-helper';

import { GraphQuery, GraphQueryType } from '@awg-views/edition-view/models/graph.model';

import {
    emptyResult,
    findQuery,
    GRAPH_QUERY_UTILS,
    initialQuery,
    isRunnableQueryType,
    switchQueryType,
} from './graph-query.utils';
import { DEFAULT_PREFIXES } from './prefix.utils';

describe('GraphQueryUtils (DONE)', () => {
    let expectedQueryList: GraphQuery[];

    beforeEach(() => {
        expectedQueryList = [
            {
                queryType: 'construct',
                queryLabel: 'Test Query 1',
                queryString:
                    'PREFIX example: <https://example.com/onto#> \n\n CONSTRUCT WHERE { ?test ?has ?success . }',
            },
            {
                queryType: 'construct',
                queryLabel: 'Test Query 2',
                queryString:
                    'PREFIX example: <https://example.com/onto#> \n\n CONSTRUCT WHERE { ?test2 ?has ?success2 . }',
            },
            {
                queryType: 'select',
                queryLabel: 'Test Query 3',
                queryString:
                    'PREFIX example: <https://example.com/onto#> \n\n SELECT * WHERE { ?test3 ?has ?success3 . }',
            },
        ];
    });

    describe('GRAPH_QUERY_UTILS', () => {
        it('... should reference all graph query utils methods', () => {
            expectToEqual(GRAPH_QUERY_UTILS, {
                emptyResult,
                findQuery,
                initialQuery,
                isRunnableQueryType,
                switchQueryType,
            });
        });
    });

    describe('METHODS', () => {
        describe('#initialQuery()', () => {
            it('... should have a method `initialQuery`', () => {
                expect(initialQuery).toBeDefined();
            });

            it('... should return the first query of the given query list with its derived query type', () => {
                const firstQuery = getItemAt(expectedQueryList, 0);
                const thirdQuery = getItemAt(expectedQueryList, 2);
                const queryList: GraphQuery[] = [{ ...thirdQuery, queryType: null }, firstQuery];

                const query = initialQuery(queryList);

                expectToEqual(query, thirdQuery);
            });

            it('... should return a copy of the first query without changing the original query', () => {
                const thirdQuery = getItemAt(expectedQueryList, 2);
                const queryList: GraphQuery[] = [{ ...thirdQuery, queryType: 'construct' }];

                const query = initialQuery(queryList);
                const firstQuery = getItemAt(queryList, 0);

                expect(query).not.toBe(firstQuery);
                expectToBe(query.queryType, 'select');
                expectToBe(firstQuery.queryType, 'construct');
            });

            it('... should return an empty query for an empty query list', () => {
                const query = initialQuery([]);

                expectToEqual(query, new GraphQuery());
            });
        });

        describe('#findQuery()', () => {
            it('... should have a method `findQuery`', () => {
                expect(findQuery).toBeDefined();
            });

            it('... should return the query from the query list if queryLabel and queryType are known', () => {
                const secondQuery = getItemAt(expectedQueryList, 1);
                const changedQuery = { ...secondQuery, queryString: 'CONSTRUCT {}' };

                const foundQuery = findQuery(expectedQueryList, changedQuery);

                expectToBe(foundQuery, secondQuery);
            });

            it('... should return the first query of the query list if no query is given', () => {
                const firstQuery = getItemAt(expectedQueryList, 0);

                const foundQuery = findQuery(expectedQueryList);

                expectToBe(foundQuery, firstQuery);
            });

            it('... should return undefined for an empty query list, with or without a given query', () => {
                const secondQuery = getItemAt(expectedQueryList, 1);

                expect(findQuery([])).toBeUndefined();
                expect(findQuery([], secondQuery)).toBeUndefined();
            });

            it('... should return the first query with the queryLabel if only the queryLabel is known', () => {
                const secondQuery = getItemAt(expectedQueryList, 1);
                const changedQuery: GraphQuery = { ...secondQuery, queryType: 'ask', queryString: '' };

                const foundQuery = findQuery(expectedQueryList, changedQuery);

                expectToBe(foundQuery, secondQuery);
            });

            it('... should return the first query of the query list if the queryLabel is unknown', () => {
                const firstQuery = getItemAt(expectedQueryList, 0);
                const secondQuery = getItemAt(expectedQueryList, 1);
                const changedQuery: GraphQuery = { ...secondQuery, queryLabel: 'unknown' };

                const foundQuery = findQuery(expectedQueryList, changedQuery);

                expectToBe(foundQuery, firstQuery);
            });
        });

        describe('#isRunnableQueryType()', () => {
            it('... should have a method `isRunnableQueryType`', () => {
                expect(isRunnableQueryType).toBeDefined();
            });

            describe('... should return true for construct and select queries', () => {
                it.each<{ desc: string; queryType: GraphQueryType }>([
                    { desc: 'construct', queryType: 'construct' },
                    { desc: 'select', queryType: 'select' },
                ])('... $desc', ({ queryType }) => {
                    const isRunnable = isRunnableQueryType(queryType);

                    expectToBe(isRunnable, true);
                });
            });

            describe('... should return false for other query types', () => {
                it.each<{ desc: string; queryType: GraphQueryType }>([
                    { desc: 'ask', queryType: 'ask' },
                    { desc: 'update', queryType: 'update' },
                    { desc: 'null', queryType: null },
                ])('... $desc', ({ queryType }) => {
                    const isRunnable = isRunnableQueryType(queryType);

                    expectToBe(isRunnable, false);
                });
            });
        });

        describe('#switchQueryType()', () => {
            const constructQuery: GraphQuery = {
                queryType: 'construct',
                queryLabel: 'Q',
                queryString: 'CONSTRUCT\nWHERE { ?test ?has ?success }',
            };
            const selectQuery: GraphQuery = {
                queryType: 'select',
                queryLabel: 'Q',
                queryString: 'SELECT ?test ?success\nWHERE { ?test ?has ?success }',
            };

            it('... should have a method `switchQueryType`', () => {
                expect(switchQueryType).toBeDefined();
            });

            it('... should switch a construct query to a select query', () => {
                const switchedQuery = switchQueryType(constructQuery, 'select');

                expectToEqual(switchedQuery, {
                    ...constructQuery,
                    queryType: 'select',
                    queryString: 'SELECT *\nWHERE { ?test ?has ?success }',
                });
            });

            it('... should switch a select query to a construct query', () => {
                const switchedQuery = switchQueryType(selectQuery, 'construct');

                expectToEqual(switchedQuery, {
                    ...selectQuery,
                    queryType: 'construct',
                    queryString: 'CONSTRUCT\nWHERE { ?test ?has ?success }',
                });
            });

            it('... should switch a lowercase construct query with explicit template to a valid select query', () => {
                const query: GraphQuery = {
                    queryType: 'construct',
                    queryLabel: 'Q',
                    queryString: 'construct { ?s ?p ?o } where { ?s ?p ?o }',
                };

                const switchedQuery = switchQueryType(query, 'select');

                expectToEqual(switchedQuery, {
                    ...query,
                    queryType: 'select',
                    queryString: 'SELECT * where { ?s ?p ?o }',
                });
            });

            it('... should not mutate the given query', () => {
                const query = { ...constructQuery };

                switchQueryType(query, 'select');

                expectToEqual(query, constructQuery);
            });

            describe('... should return a query with the type of its edited query string for', () => {
                it.each<{ desc: string; query: GraphQuery; targetType: GraphQueryType }>([
                    { desc: 'a construct query', query: constructQuery, targetType: 'construct' },
                    { desc: 'a select query', query: selectQuery, targetType: 'select' },
                ])('... $desc', ({ query, targetType }) => {
                    const switchedQuery = switchQueryType({ ...query, queryType: 'ask' }, targetType);

                    expectToEqual(switchedQuery, query);
                });
            });

            describe('... should return null for', () => {
                it.each<{ desc: string; queryString: string; targetType: GraphQueryType }>([
                    {
                        desc: 'a construct query with an unclosed template to a select query',
                        queryString: 'CONSTRUCT { ?s ?p ?o',
                        targetType: 'select',
                    },
                    {
                        desc: 'a select query with a non-triples pattern to a construct query',
                        queryString: 'SELECT *\nWHERE { ?s ?p ?o OPTIONAL { ?o ?q ?r } }',
                        targetType: 'construct',
                    },
                    { desc: 'an ask query to a select query', queryString: 'ASK {}', targetType: 'select' },
                    { desc: 'an ask query to a construct query', queryString: 'ASK {}', targetType: 'construct' },
                    { desc: 'a query to a type without conversion', queryString: 'SELECT * {}', targetType: 'ask' },
                    { desc: 'an empty query to a construct query', queryString: '', targetType: 'construct' },
                ])('... $desc', ({ queryString, targetType }) => {
                    const switchedQuery = switchQueryType({ ...selectQuery, queryString }, targetType);

                    expect(switchedQuery).toBeNull();
                });
            });
        });

        describe('#emptyResult()', () => {
            it('... should have a method `emptyResult`', () => {
                expect(emptyResult).toBeDefined();
            });

            it('... should return an empty construct result for construct queries', () => {
                const result = emptyResult('construct');

                expectToEqual(result, { kind: 'construct', quads: [], prefixes: DEFAULT_PREFIXES });
            });

            it('... should return an empty select result for select queries', () => {
                const result = emptyResult('select');

                expectToEqual(result, {
                    kind: 'select',
                    variables: [],
                    bindings: [],
                    prefixes: DEFAULT_PREFIXES,
                });
            });

            describe('... should return an unsupported result for other query types', () => {
                it.each<{ desc: string; queryType: GraphQueryType }>([
                    { desc: 'ask', queryType: 'ask' },
                    { desc: 'null', queryType: null },
                ])('... $desc', ({ queryType }) => {
                    const result = emptyResult(queryType);

                    expectToEqual(result, { kind: 'unsupported', queryType });
                });
            });
        });
    });
});
