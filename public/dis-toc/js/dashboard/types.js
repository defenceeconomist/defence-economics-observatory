/**
 * @fileoverview Shared JSDoc contracts for the dashboard application.
 *
 * This module has no runtime responsibilities. Its exported JSDoc typedefs
 * describe the records exchanged by the data, model, controller, and view
 * modules. The empty export keeps the file in ES-module scope.
 */

/** @typedef {Record<string, string>} CsvRow */

/**
 * A CSV result whose array instance also records the source column names.
 *
 * @typedef {Array<CsvRow> & {columns: Array<string>}} CsvRows
 */

/**
 * The subset of D3 used by the dashboard. Additional D3 methods are allowed
 * because the vendored library is supplied as a browser global.
 *
 * @typedef {Object} D3Api
 * @property {(text: string) => Array<Array<string>>} csvParseRows Parses CSV text into rows.
 * @property {(values: Array<Object>, key: function(Object): * ) => Map<*, Array<Object>>} group Groups records by a key.
 * @property {function(*): *} select Creates a D3 selection.
 * @property {function(): *} zoom Creates a zoom behaviour.
 * @property {function(): *} line Creates a line generator.
 * @property {*} curveBasis The basis-curve interpolation token.
 * @property {*} zoomIdentity The identity zoom transform.
 * @property {*} easeCubicOut The cubic-out easing function.
 */

/**
 * Legend and rendering metadata for a node type.
 *
 * @typedef {Object} ElementType
 * @property {string} id Stable type identifier.
 * @property {string} label Human-readable type label.
 * @property {string} description Explanation shown to dashboard users.
 * @property {string} color Node fill colour.
 * @property {string} stroke Node outline colour.
 */

/**
 * Width and height of a complete graph state, in SVG user units.
 *
 * @typedef {Object} StrandLayout
 * @property {number} width
 * @property {number} height
 */

/**
 * Centre position and dimensions of a rendered node, in SVG user units.
 *
 * @typedef {Object} NodeLayout
 * @property {number} x
 * @property {number} y
 * @property {number} width
 * @property {number} height
 */

/**
 * Options accepted by the normalized node constructor.
 *
 * @typedef {Object} NodeOptions
 * @property {string} id Globally unique rendered-node identifier.
 * @property {string} [localId] Identifier within the source strand.
 * @property {string} [displayCode] Short code rendered above the label.
 * @property {string} strandId Owning strand identifier.
 * @property {string} type Element-type identifier.
 * @property {string} typeLabel Human-readable element type.
 * @property {string} label Full node label.
 * @property {number} x Horizontal centre position.
 * @property {number} y Vertical centre position.
 * @property {number} width Node width.
 * @property {number} [height] Explicit node height.
 * @property {string} fill Fill colour.
 * @property {string} stroke Outline colour.
 * @property {string} [style]
 * @property {boolean} [isTopNode] Whether the node represents the current strand.
 * @property {Array<string>} [childStrandIds] Nested strands reachable from the node.
 * @property {string} [paragraphId]
 * @property {string} [actionId]
 * @property {string} [outcomeId]
 * @property {string} [chapterId]
 * @property {string} [sourceEvidence]
 * @property {string} [sourceRecordId]
 * @property {boolean} [isPublishedAction]
 * @property {string} [inputKey]
 * @property {string} [inputRole]
 * @property {Array<string>} [sourcePages]
 * @property {string} [provenance]
 * @property {string} [assertionStatus]
 * @property {string} [evidenceStrength]
 * @property {string} [timeHorizon]
 * @property {string} [owner]
 * @property {Array<*>} [beneficiaries]
 * @property {Array<*>} [indicators]
 * @property {string} [measurementStatus]
 * @property {string} [evaluationPriority]
 * @property {boolean} [isActionSummaryCard]
 * @property {string} [summaryTitle]
 * @property {string} [summaryMechanism]
 * @property {string} [summaryContribution]
 * @property {number} [lineLength] Preferred label line length.
 * @property {number} [maxLines] Maximum rendered label lines.
 */

/**
 * A normalized graph node consumed by all views.
 *
 * @typedef {Object} DashboardNode
 * @property {string} id
 * @property {string} localId
 * @property {string} displayCode
 * @property {string} strandId
 * @property {string} type
 * @property {string} typeLabel
 * @property {string} label
 * @property {Array<string>} labelLines
 * @property {boolean} isTopNode
 * @property {Array<string>} childStrandIds
 * @property {NodeLayout} layout
 * @property {string} fill
 * @property {string} stroke
 * @property {string} style
 * @property {string} paragraphId
 * @property {string} actionId
 * @property {string} outcomeId
 * @property {string} chapterId
 * @property {string} sourceEvidence
 * @property {string} sourceRecordId
 * @property {boolean} isPublishedAction
 * @property {string} inputKey
 * @property {string} inputRole
 * @property {Array<string>} sourcePages
 * @property {string} provenance
 * @property {string} assertionStatus
 * @property {string} evidenceStrength
 * @property {string} timeHorizon
 * @property {string} owner
 * @property {Array<*>} beneficiaries
 * @property {Array<*>} indicators
 * @property {string} measurementStatus
 * @property {string} evaluationPriority
 * @property {boolean} isActionSummaryCard
 * @property {string} summaryTitle
 * @property {string} summaryMechanism
 * @property {string} summaryContribution
 * @property {Array<string>} summaryTitleLines
 * @property {Array<string>} summaryMechanismLines
 * @property {Array<string>} summaryContributionLines
 */

/**
 * A normalized directed relationship between two nodes.
 *
 * @typedef {Object} DashboardEdge
 * @property {string} id
 * @property {string} source Source node identifier.
 * @property {string} target Target node identifier.
 * @property {string} kind Relationship kind, normally `causal` or `assumption`.
 * @property {string} style Visual line style.
 * @property {string} color Stroke colour.
 * @property {string} sourceEvidence
 * @property {'source_explicit'|'analytical_inference'|string} evidenceBasis
 * @property {string} analyticalRationale
 * @property {Array<string>} sourceRecordIds
 * @property {string} actionId
 * @property {string} paragraphId
 * @property {string} [svgPath] Precomputed SVG path data.
 * @property {Array<{x: number, y: number}>} [path] Intermediate path points.
 */

/**
 * One navigable graph state.
 *
 * `nodesById` and `edgesByNodeId` are added in place by model indexing.
 *
 * @typedef {Object} DashboardStrand
 * @property {string} id
 * @property {string} title
 * @property {string} [strandType]
 * @property {string} canonicalId
 * @property {Array<string>} breadcrumbIds
 * @property {?string} parentNodeId
 * @property {string} summary
 * @property {string} [fullText]
 * @property {string} [paragraphId]
 * @property {string} [actionId]
 * @property {string} [outcomeId]
 * @property {string} [chapterId]
 * @property {Array<string>} [sourcePages]
 * @property {Array<DashboardNode>} nodes
 * @property {Array<DashboardEdge>} edges
 * @property {StrandLayout} layout
 * @property {Map<string, DashboardNode>} [nodesById]
 * @property {Map<string, DashboardEdge>} [edgesById]
 * @property {Map<string, Array<DashboardEdge>>} [edgesByNodeId]
 */

/**
 * A flattened chapter, outcome, or action hierarchy record.
 *
 * @typedef {Object} HierarchyRow
 * @property {string} id
 * @property {'chapter'|'outcome'|'action'|string} kind
 * @property {string} label
 * @property {string} strandId
 * @property {string} nodeId
 * @property {string} [paragraph]
 * @property {string} [paragraphId]
 * @property {string} [chapterId]
 * @property {string} [outcomeId]
 * @property {string} [parentId]
 */

/**
 * Hierarchical mapping records before flattening.
 *
 * @typedef {Object} RawHierarchy
 * @property {Array<RawChapter>} chapters
 */

/** @typedef {{id: string, paragraph_id: string, label: string, outcomes: Array<RawOutcome>}} RawChapter */
/** @typedef {{id: string, paragraph_id: string, label: string, strand_id: string, actions: Array<RawAction>}} RawOutcome */
/** @typedef {{id: string, paragraph_id: string, label: string, strand_id: string, toc_node_id: string}} RawAction */

/**
 * A source node before normalization. Snake-case fields are canonical; the
 * camel-case variants support already-normalized or legacy data.
 *
 * @typedef {Object<string, *>} RawNode
 */

/** @typedef {Object<string, *>} RawEdge */
/** @typedef {Object<string, *>} RawStrand */

/**
 * Graph metadata loaded from `graph.json`.
 *
 * @typedef {Object} RawGraph
 * @property {Object<string, *>} source
 * @property {Array<ElementType>} legend
 * @property {Object<string, number>} counts
 * @property {*} validation_summary
 */

/**
 * Dashboard input assembled from graph JSON and CSV records.
 *
 * @typedef {Object} RawDashboardData
 * @property {Object<string, *>} meta
 * @property {RawHierarchy|Array<HierarchyRow>} hierarchy
 * @property {Array<RawStrand>} strands
 */

/**
 * Normalized metadata used by controls and views.
 *
 * @typedef {Object} DashboardMeta
 * @property {string} title
 * @property {string} sourceTitle
 * @property {string} sourceUrl
 * @property {string} generatedDate
 * @property {Array<ElementType>} elementTypes
 * @property {Object<string, number>} counts
 * @property {*} validation
 */

/**
 * Fully normalized data consumed by the dashboard model.
 *
 * @typedef {Object} DashboardData
 * @property {DashboardMeta} meta
 * @property {Array<HierarchyRow>} hierarchy
 * @property {Array<DashboardStrand>} strands
 */

/**
 * Cached maps built from normalized dashboard data.
 *
 * @typedef {Object} DashboardIndexes
 * @property {Map<string, DashboardStrand>} strandsById
 * @property {Map<string, DashboardStrand>} strandsByCanonicalId
 * @property {Map<string, HierarchyRow>} hierarchyById
 * @property {Map<string, DashboardNode>} nodesById
 */

/** @typedef {{strandId: string, selectedNodeId: ?string}} BreadcrumbTarget */

/**
 * A breadcrumb rendered in the dashboard header.
 *
 * @typedef {Object} Breadcrumb
 * @property {string} id
 * @property {string} code
 * @property {string} label
 * @property {boolean} current
 * @property {?BreadcrumbTarget} target
 */

/**
 * A destination resolved for an intermediate outcome.
 *
 * @typedef {Object} IntermediateOutcomeTarget
 * @property {string} strandId
 * @property {?string} selectedNodeId
 * @property {?string} selectedNodeType
 * @property {string} detail
 */

/**
 * Visible connectivity around a selected node.
 *
 * @typedef {Object} SelectedContext
 * @property {?string} selectedId
 * @property {Set<string>} pathNodeIds
 * @property {Set<string>} successorNodeIds
 * @property {Set<string>} connectedNodeIds
 * @property {Set<string>} pathEdgeIds
 * @property {Set<string>} successorEdgeIds
 * @property {Set<string>} connectedEdgeIds
 */

/**
 * Public query API returned by `createDashboardModel`.
 *
 * @typedef {Object} DashboardModel
 * @property {DashboardData} data
 * @property {(strandId: string) => DashboardStrand} getStrand
 * @property {(strandId: string) => boolean} hasStrand
 * @property {(strand: ?DashboardStrand, nodeId: string) => ?DashboardNode} getNode
 * @property {(strand: ?DashboardStrand, edgeId: string) => ?DashboardEdge} getEdge
 * @property {(actionId: string) => ?IntermediateOutcomeTarget} resolveActionTarget
 * @property {(strand: ?DashboardStrand) => ?DashboardNode} getParentNode
 * @property {(node: ?DashboardNode) => Array<DashboardStrand>} getChildStrands
 * @property {(strand: DashboardStrand) => Array<Breadcrumb>} getBreadcrumbs
 * @property {(node: DashboardNode) => Array<HierarchyRow>} intermediateOutcomeRows
 * @property {(node: DashboardNode, row: HierarchyRow) => ?IntermediateOutcomeTarget} resolveIntermediateOutcomeTarget
 * @property {(strand: DashboardStrand, activeTypes: Set<string>) => Set<string>} getVisibleNodeIds
 * @property {(strand: DashboardStrand, visibleNodeIds: Set<string>) => Array<DashboardEdge>} getVisibleEdges
 * @property {(selectedNodeId: ?string, visibleNodeIds: Set<string>, visibleEdges: Array<DashboardEdge>) => SelectedContext} getSelectedContext
 * @property {(strand: DashboardStrand, nodeIds: Set<string>, excludedNodeId?: string) => Array<DashboardNode>} getContextNodes
 * @property {(strand: DashboardStrand, node: ?DashboardNode) => boolean} isTopLayerPolicyOutcome
 */

/**
 * Current information-panel position relative to the map stage, in pixels.
 *
 * @typedef {Object} PanelPosition
 * @property {number} x
 * @property {number} y
 * @property {number} width
 * @property {number} height
 */

/**
 * Pointer state retained while dragging the information panel.
 *
 * @typedef {Object} PanelDrag
 * @property {number} pointerId
 * @property {number} startClientX
 * @property {number} startClientY
 * @property {number} startX
 * @property {number} startY
 * @property {number} width
 * @property {number} height
 */

/**
 * A source-text record loaded from `extracted.csv`.
 *
 * @typedef {Object} ExtractRecord
 * @property {string} id
 * @property {string} text
 * @property {string} [paragraph_id]
 * @property {string} [label]
 * @property {Array<string>} [source_pages]
 */

/**
 * Mutable controller state owned by the application module.
 *
 * @typedef {Object} DashboardState
 * @property {?DashboardModel} model
 * @property {Map<string, ExtractRecord>} extracted
 * @property {string} strandId
 * @property {?string} selectedNodeId
 * @property {?string} selectedEdgeId
 * @property {Set<string>} activeTypes
 * @property {?number} resizeTimer
 * @property {boolean} infoPanelMinimized
 * @property {?PanelPosition} infoPanelPosition
 * @property {?PanelDrag} infoPanelDrag
 * @property {boolean} sidebarMinimized
 * @property {?('forward'|'back'|string)} transitionDirection
 */

/**
 * Read-only-by-convention state passed from the controller to views.
 *
 * @typedef {Object} DashboardSnapshot
 * @property {DashboardStrand} strand
 * @property {string} strandId
 * @property {?string} selectedNodeId
 * @property {?string} selectedEdgeId
 * @property {Set<string>} activeTypes
 * @property {Map<string, ExtractRecord>} extracted
 * @property {boolean} infoPanelMinimized
 * @property {?PanelPosition} infoPanelPosition
 * @property {?PanelDrag} infoPanelDrag
 * @property {boolean} sidebarMinimized
 * @property {?string} transitionDirection
 */

/**
 * Controller callbacks available to dashboard views.
 *
 * @typedef {Object} DashboardActions
 * @property {(strandId: string, selectedNodeId?: ?string, direction?: ?string, selectedNodeType?: ?string) => void} openStrand
 * @property {(node: DashboardNode) => void} selectNode
 * @property {(edge: DashboardEdge) => void} selectEdge
 * @property {(node: DashboardNode) => void} selectConnectedNode
 * @property {() => void} clearSelection
 * @property {(node: DashboardNode) => void} drillNode
 * @property {() => void} goToParent
 * @property {(typeId: string) => void} toggleType
 * @property {(patch: Partial<DashboardState>) => void} updatePanelState
 * @property {() => void} toggleSidebar
 */

/**
 * Required dashboard DOM elements collected during initialization.
 *
 * @typedef {Object} DashboardElements
 * @property {HTMLElement} appLayout
 * @property {HTMLElement} topBarActions
 * @property {HTMLElement} mapStage
 * @property {SVGSVGElement} mapSvg
 * @property {HTMLButtonElement} toggleSidebar
 * @property {HTMLSelectElement} strandSelect
 * @property {HTMLElement} typeFilters
 * @property {HTMLElement} strandSummary
 * @property {HTMLElement} infoPanel
 * @property {HTMLElement} infoPanelHeader
 * @property {HTMLElement} infoBody
 * @property {HTMLButtonElement} clearSelection
 * @property {HTMLButtonElement} toggleInfoPanel
 * @property {HTMLElement} status
 * @property {HTMLElement} breadcrumbs
 * @property {HTMLButtonElement} zoomIn
 * @property {HTMLButtonElement} zoomOut
 * @property {HTMLButtonElement} fitView
 * @property {HTMLButtonElement} goParent
 * @property {HTMLDialogElement} sourceTextModal
 * @property {HTMLElement} sourceTextTitle
 * @property {HTMLElement} sourceTextBody
 * @property {HTMLButtonElement} closeSourceText
 * @property {HTMLButtonElement} openDashboardHelp
 * @property {HTMLDialogElement} dashboardHelpModal
 * @property {HTMLButtonElement} closeDashboardHelp
 * @property {HTMLButtonElement} dashboardHelpDone
 * @property {HTMLInputElement} dashboardHelpDismiss
 */

/** @typedef {{render: (snapshot: DashboardSnapshot) => void, renderSidebarState: (snapshot: DashboardSnapshot) => void, attachEvents: () => void}} ControlsView */
/** @typedef {{setup: () => void, render: (snapshot: DashboardSnapshot) => void, fit: (strand: DashboardStrand) => void, zoomBy: (factor: number) => void}} GraphView */
/** @typedef {{render: (snapshot: DashboardSnapshot) => void, applyPosition: (snapshot: DashboardSnapshot) => void, attachEvents: (getSnapshot: function(): DashboardSnapshot) => void}} InfoPanelView */

export {};
