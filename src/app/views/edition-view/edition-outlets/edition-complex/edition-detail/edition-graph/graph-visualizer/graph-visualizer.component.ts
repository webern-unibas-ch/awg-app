/*
 * This component is adapted from Mads Holten's SPARQL Visualizer
 * cf. https://github.com/MadsHolten/sparql-visualizer
 */
import { Component, computed, inject, input, linkedSignal, resource, untracked } from '@angular/core';

import { ToastComponent } from '@awg-shared/toast/toast.component';
import { ToastMessage, ToastService } from '@awg-shared/toast/toast.service';
import { ERROR_UTILS } from '@awg-shared/utils/error-utils';
import { ViewHandleTypes } from '@awg-shared/view-handle-button-group/view-handle.model';
import { GraphQuery, GraphQueryType, GraphRdfData } from '@awg-views/edition-view/models/graph.model';

import { GraphEditorSparqlComponent } from './editor/sparql/graph-editor-sparql.component';
import { GraphEditorTriplesComponent } from './editor/triples/graph-editor-triples.component';
import { ResultGraphNode } from './models/result-graph.model';
import { SparqlQueryRequest, SparqlQueryRun, SparqlResult } from './models/sparql-result.model';
import { GraphResultsConstructComponent } from './results/construct/graph-results-construct.component';
import { GraphResultsSelectComponent } from './results/select/graph-results-select.component';
import { GraphResultsStatusComponent } from './results/status/graph-results-status.component';
import { GraphResultsUnsupportedComponent } from './results/unsupported/graph-results-unsupported.component';
import { SparqlQueryService } from './services/sparql-query.service';
import { GRAPH_QUERY_UTILS } from './utils/graph-query.utils';
import { SPARQL_UTILS } from './utils/sparql.utils';

/**
 * The GraphVisualizer component.
 *
 * It contains panels to input RDF triples and a SPARQL query
 * and to visualize a graph via the {@link ForceGraphComponent}.
 */
@Component({
    selector: 'awg-graph-visualizer',
    templateUrl: './graph-visualizer.component.html',
    styleUrl: './graph-visualizer.component.scss',
    imports: [
        GraphEditorSparqlComponent,
        GraphEditorTriplesComponent,
        GraphResultsConstructComponent,
        GraphResultsSelectComponent,
        GraphResultsStatusComponent,
        GraphResultsUnsupportedComponent,
        ToastComponent,
    ],
})
export class GraphVisualizerComponent {
    /**
     * Private readonly injection variable: _sparqlQueryService.
     *
     * It keeps the instance of the injected SparqlQueryService.
     */
    private readonly _sparqlQueryService = inject(SparqlQueryService);

    /**
     * Private readonly injection variable: _toastService.
     *
     * It keeps the instance of the injected ToastService.
     */
    private readonly _toastService = inject(ToastService);

    /**
     * Readonly input signal: rdfData.
     *
     * It holds the RDF data (triples and queries) of the graph.
     */
    readonly rdfData = input.required<GraphRdfData>();

    /**
     * Readonly input signal: isFullscreenMode.
     *
     * It holds a boolean flag if fullscreenMode is active.
     */
    readonly isFullscreenMode = input<boolean>(false);

    /**
     * Readonly variable: defaultForceGraphHeight.
     *
     * It keeps the default height for the force graph.
     */
    readonly defaultForceGraphHeight = 500;

    /**
     * Readonly computed signal: queryList.
     *
     * It holds the query list from the RDF input data.
     */
    readonly queryList = computed(() => this.rdfData().queryList);

    /**
     * Readonly linked signal: triples.
     *
     * It holds the triples of the graph visualization
     * (reset to the triples from the RDF input data whenever they change).
     */
    readonly triples = linkedSignal(() => this.rdfData().triples);

    /**
     * Readonly linked signal: query.
     *
     * It holds the query of the graph visualization
     * (reset to the first query of the query list whenever it changes).
     */
    readonly query = linkedSignal<GraphQuery>(() => GRAPH_QUERY_UTILS.initialQuery(this.queryList()));

    /**
     * Readonly resource: queryRun.
     *
     * It holds the run of the latest requested query.
     * Stale runs are cancelled when a new query is requested.
     *
     * Note: `resource` is still experimental in Angular.
     */
    readonly queryRun = resource<SparqlQueryRun, SparqlQueryRequest | undefined>({
        params: () => this._runnableRequest(),
        loader: ({ params, abortSignal }) => this._runQuery(params, abortSignal),
    });

    /**
     * Readonly computed signal: queryResult.
     *
     * It holds the result of the latest query run
     * (undefined while the query is running).
     */
    readonly queryResult = computed<SparqlResult | undefined>(() =>
        this.queryRun.isLoading() ? undefined : this.queryRun.value()?.result
    );

    /**
     * Readonly computed signal: queryTime.
     *
     * It holds the duration of the latest query run.
     */
    readonly queryTime = computed(() => this.queryRun.value()?.durationMs ?? 0);

    /**
     * Private readonly linked signal: _queryRequest.
     *
     * It holds the latest requested query (reset to the current query and triples on input change,
     * which are reset themselves). Only {@link performQuery} requests a new run, not edits of query or triples.
     */
    private readonly _queryRequest = linkedSignal<GraphRdfData, SparqlQueryRequest>({
        source: this.rdfData,
        computation: () => untracked(() => this._createQueryRequest()),
    });

    /**
     * Private readonly computed signal: _runnableRequest.
     *
     * It holds the latest requested query if it can be run
     * (only construct and select queries for now), otherwise undefined.
     */
    private readonly _runnableRequest = computed<SparqlQueryRequest | undefined>(() => {
        const request = this._queryRequest();
        return GRAPH_QUERY_UTILS.isRunnableQueryType(request.queryType) ? request : undefined;
    });

    /**
     * Public method: resetTriples.
     *
     * It resets the triples to the triples
     * from the RDF input data.
     *
     * @returns {void} Resets the triples.
     */
    resetTriples(): void {
        const initialTriples = this.rdfData().triples;
        if (!initialTriples) {
            return;
        }
        this.triples.set(initialTriples);
    }

    /**
     * Public method: resetQuery.
     *
     * It resets a given query to its initial value from the query list
     * (or to the first query of the list if the query is unknown or not given),
     * keeps its type (and thus the view) if possible, and performs it.
     *
     * @param {GraphQuery} [query] The given sample query.
     * @returns {void} Resets and performs the query.
     */
    resetQuery(query?: GraphQuery): void {
        const foundQuery = GRAPH_QUERY_UTILS.findQuery(this.queryList(), query);
        if (!foundQuery) {
            return;
        }

        const resetQuery = this._switchToQueryType(foundQuery, query?.queryType ?? null);
        this.query.set({ ...resetQuery });

        this.performQuery();
    }

    /**
     * Public method: performQuery.
     *
     * It requests a run of the current query against the current triples.
     *
     * @returns {void} Performs the query.
     */
    performQuery(): void {
        const queryType = SPARQL_UTILS.getQueryType(this.query().queryString);
        this.query.update(currentQuery => ({ ...currentQuery, queryType }));

        this._queryRequest.set(this._createQueryRequest());
    }

    /**
     * Public method: onGraphClick.
     *
     * It is called when a node in the graph is clicked.
     *
     * @returns {void} Logs the click event.
     */
    onGraphNodeClick(node: ResultGraphNode): void {
        if (!node) {
            return;
        }

        this.showToastMessage(
            new ToastMessage(
                node.shortName,
                `GraphVisualizerComponent# graphClick on node ${node.shortName}\n\n Label: ${node.label}`,
                5000
            ),
            'info'
        );
    }

    /**
     * Public method: onTableNodeClick.
     *
     * It performs a query for a given URI from the result table.
     *
     * @param {string} URI The given URI.
     * @returns {void} Performs the query with the given URI.
     */
    onTableNodeClick(URI: string): void {
        if (!URI) {
            return;
        }
        console.info('GraphVisualizerComponent# tableClick on URI', URI);

        /* TODO
        this.query.queryString = `CONSTRUCT {\n\t<${URI}> ?p ?o .\n\t?s ?p1 <${URI}> .\n}\nWHERE {\n\t<${URI}> ?p ?o .\n\t?s ?p1 <${URI}> .\n}`;

        this.performQuery();
        */
    }

    /**
     * Public method: showToastMessage.
     *
     * It shows a given toast message with the specified type via the ToastService.
     *
     * @param {ToastMessage} toastMessage The given toast message.
     * @param {'error' | 'info'} type The type of message to display.
     * @returns {void} Shows the message.
     */
    showToastMessage(toastMessage: ToastMessage, type: 'error' | 'info' = 'info'): void {
        this._toastService.showMessage(toastMessage, type);
    }

    /**
     * Private method: _createQueryRequest.
     *
     * It creates a request of the current query against the current triples.
     *
     * @returns {SparqlQueryRequest} The query request.
     */
    private _createQueryRequest(): SparqlQueryRequest {
        const { queryType, queryString } = this.query();
        return { queryType, queryString, triples: this.triples() };
    }

    /**
     * Private method: _switchToQueryType.
     *
     * It switches a given query to a given query type.
     *
     * @param {GraphQuery} query The given query.
     * @param {GraphQueryType} queryType The given query type.
     * @returns {GraphQuery} The switched query, or the given query if it cannot be switched.
     */
    private _switchToQueryType(query: GraphQuery, queryType: GraphQueryType): GraphQuery {
        if (!GRAPH_QUERY_UTILS.isRunnableQueryType(queryType)) {
            return query;
        }

        const viewType = queryType === 'select' ? ViewHandleTypes.TABLE : ViewHandleTypes.GRAPH;
        return GRAPH_QUERY_UTILS.switchQueryType(query, viewType) ?? query;
    }

    /**
     * Private method: _runQuery.
     *
     * It runs a requested query and shows the completed query in the editor (unless edited meanwhile).
     * On errors, it logs, shows a toast and returns an empty result. Cancelled runs have no side effects.
     *
     * @param {SparqlQueryRequest} request The given query request.
     * @param {AbortSignal} abortSignal The given abort signal of the run.
     * @returns {Promise<SparqlQueryRun>} The run of the query.
     */
    private async _runQuery(request: SparqlQueryRequest, abortSignal: AbortSignal): Promise<SparqlQueryRun> {
        // Capture start time of query
        const startTime = performance.now();

        try {
            const queryRun = await this._sparqlQueryService.run(request.queryString, request.triples);

            // Do not overwrite edits of the query made while the query was running
            if (!abortSignal.aborted && this.query().queryString === request.queryString) {
                this.query.update(currentQuery => ({ ...currentQuery, queryString: queryRun.query }));
            }

            return queryRun;
        } catch (err) {
            if (!abortSignal.aborted) {
                console.error('#runQuery got error:', err);

                const errorTitle = err instanceof Error ? err.name : 'Query Error';
                this.showToastMessage(new ToastMessage(errorTitle, ERROR_UTILS.getErrorMessage(err), 5000), 'error');
            }

            return {
                query: request.queryString,
                result: GRAPH_QUERY_UTILS.emptyResult(request.queryType),
                durationMs: performance.now() - startTime,
            };
        }
    }
}
