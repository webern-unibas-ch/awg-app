import { beforeEach, describe, expect, it } from 'vitest';

import { expectToBe, expectToEqual, getItemAt } from '@testing/expect-helper';

import { ViewHandleTypes } from '@awg-shared/view-handle-button-group/view-handle.model';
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

            describe('... should return the given query as is, if', () => {
                it('... only queryLabel is known but not queryType', () => {
                    const secondQuery = getItemAt(expectedQueryList, 1);
                    const thirdQuery = getItemAt(expectedQueryList, 2);
                    const changedQuery: GraphQuery = {
                        ...secondQuery,
                        queryType: 'select',
                        queryString: thirdQuery.queryString,
                    };

                    const foundQuery = findQuery(expectedQueryList, changedQuery);

                    expectToBe(foundQuery, changedQuery);
                });

                it('... only queryType is known but not queryLabel', () => {
                    const secondQuery = getItemAt(expectedQueryList, 1);
                    const changedQuery: GraphQuery = { ...secondQuery, queryLabel: 'select all tests' };

                    const foundQuery = findQuery(expectedQueryList, changedQuery);

                    expectToBe(foundQuery, changedQuery);
                });

                it('... given query is not in queryList', () => {
                    const changedQuery: GraphQuery = {
                        queryType: 'select',
                        queryLabel: 'Test Query 4',
                        queryString:
                            'PREFIX example: <https://example.com/onto#> \n\n SELECT * WHERE { ?test4 ?has ?success4 . }',
                    };

                    const foundQuery = findQuery(expectedQueryList, changedQuery);

                    expectToBe(foundQuery, changedQuery);
                });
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

            it('... should switch a construct query to a select query for the table view', () => {
                const switchedQuery = switchQueryType(constructQuery, ViewHandleTypes.TABLE);

                expectToEqual(switchedQuery, {
                    ...constructQuery,
                    queryType: 'select',
                    queryString: 'SELECT *\nWHERE { ?test ?has ?success }',
                });
            });

            it('... should switch a select query to a construct query for the graph view', () => {
                const switchedQuery = switchQueryType(selectQuery, ViewHandleTypes.GRAPH);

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

                const switchedQuery = switchQueryType(query, ViewHandleTypes.TABLE);

                expectToEqual(switchedQuery, {
                    ...query,
                    queryType: 'select',
                    queryString: 'SELECT * where { ?s ?p ?o }',
                });
            });

            it('... should not mutate the given query', () => {
                const query = { ...constructQuery };

                switchQueryType(query, ViewHandleTypes.TABLE);

                expectToEqual(query, constructQuery);
            });

            describe('... should return an equal query for', () => {
                it.each([
                    {
                        desc: 'a construct query and the graph view',
                        query: constructQuery,
                        viewType: ViewHandleTypes.GRAPH,
                    },
                    { desc: 'a select query and the table view', query: selectQuery, viewType: ViewHandleTypes.TABLE },
                    { desc: 'any query and the grid view', query: constructQuery, viewType: ViewHandleTypes.GRID },
                    {
                        desc: 'any query and an unknown view',
                        query: constructQuery,
                        viewType: undefined as unknown as ViewHandleTypes,
                    },
                ])('... $desc', ({ query, viewType }) => {
                    const switchedQuery = switchQueryType(query, viewType);

                    expectToEqual(switchedQuery, query);
                });
            });

            describe('... should return a query with the type of its edited query string for', () => {
                it.each([
                    { desc: 'the graph view', query: constructQuery, viewType: ViewHandleTypes.GRAPH },
                    { desc: 'the table view', query: selectQuery, viewType: ViewHandleTypes.TABLE },
                ])('... $desc', ({ query, viewType }) => {
                    const switchedQuery = switchQueryType({ ...query, queryType: 'ask' }, viewType);

                    expectToEqual(switchedQuery, query);
                });
            });

            describe('... should return null for', () => {
                it.each([
                    {
                        desc: 'a construct query with an unclosed template and the table view',
                        queryString: 'CONSTRUCT { ?s ?p ?o',
                        viewType: ViewHandleTypes.TABLE,
                    },
                    {
                        desc: 'a select query with a non-triples pattern and the graph view',
                        queryString: 'SELECT *\nWHERE { ?s ?p ?o OPTIONAL { ?o ?q ?r } }',
                        viewType: ViewHandleTypes.GRAPH,
                    },
                    { desc: 'an ask query and the table view', queryString: 'ASK {}', viewType: ViewHandleTypes.TABLE },
                    { desc: 'an ask query and the graph view', queryString: 'ASK {}', viewType: ViewHandleTypes.GRAPH },
                    { desc: 'an empty query and the graph view', queryString: '', viewType: ViewHandleTypes.GRAPH },
                ])('... $desc', ({ queryString, viewType }) => {
                    const switchedQuery = switchQueryType({ ...selectQuery, queryString }, viewType);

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
