export const categories = ['Markets and costs', 'Arms trade and equipment', 'Evidence and evaluation', 'Models and methods'];
const entry = (id, title, category, group, type, description, url, tags, links = []) => ({id,title,category:categories[category],group,type,description,url,tags,links});
export const catalogue = [
entry('defence-atlas','Defence Atlas',1,'tools','Map collection','Explore six interactive maps covering defence spending, international arms transfers, organised violence, migration flows, terrorist events and UN deployment.','/atlas/',['geography','maps'],[
 {title:'Defence spending',url:'/atlas-spending/'},
 {title:'Arms trade',url:'/atlas-arms-trade/'},
 {title:'UN deployment',url:'/atlas-deployment/'},
 {title:'Conflict',url:'/atlas-conflict/'},
 {title:'Terrorist events',url:'/atlas-terrorism/'},
 {title:'Migration flows',url:'/atlas-migration/'}
]),
entry('defence-statistics','UK Defence Statistics',2,'tools','Dashboard','Browse recent trends and full reviewed histories for MOD personnel, expenditure, exports, health and safety, estate, housing and surveys.','/defence-statistics/',['MOD','official statistics','time series','personnel','expenditure','exports','health','housing']),
entry('suppliers','MOD Supplier Monitor',0,'tools','Dashboard','Connect MOD supplier payments with share-price performance, portfolio comparisons and company news.','/stockmonitor/',['stocks','procurement','markets','payments','contracts'],[
 {title:'Background note on procurement contracts',url:'/knowledgebase/defenceeconomics/notes/smith-defence-acquisition-procurement/sections/05-contracts.html'},
 {title:'Read Smith’s chapter on contracts',url:'/researchlibrary/books/defence-acquisition-procurement-smith/read/defence-acquisition-procurement-smith:ch05-chapter-5-contracts-how-to-buy-the-weapons'}
]),
entry('prices','Defence Supplier Prices',0,'tools','Dashboard','Compare UK equipment and labour costs with international partners and rivals, including sterling exposure and source downloads.','/ons-defence-prices/',['inflation','labour','costs','international'],[{title:'Open price explorer',url:'/ons-defence-prices/explorer.html'}]),
entry('arms','Arms Trade',1,'tools','Map explorer','Explore international transfers of major conventional arms by supplier and recipient.','/atlas-arms-trade/',['Arms Atlas','SIPRI','exports','imports','trade','networks']),
entry('military-balance','Military Equipment Inventory',1,'tools','Explorer','Browse Military Balance 2026 equipment by type or inventory observation, inspect Military Periscope and supplementary evidence, and export the inventory table.','/knowledgegraph/',['global','inventory','knowledge graph','builders','service years','Military Balance','Military Periscope']),
entry('dpe','Defence and Peace Economics',2,'research','Article index','Browse the journal by volume and issue, read abstracts and discover research by topic.','/dpe/',['journal','bibliography','articles','peace']),
entry('evaluation','Evaluation Database',2,'research','Database','Find defence evaluations and audits, including methods, findings, transferable lessons and original evidence.','/evaluation-database/',['audit','NATO','impact','evidence']),
entry('parliament-watch','Parliament Watch',2,'tools','Dashboard','Follow Commons party composition, Ministry of Defence written questions and answers, and parliamentary committee business.','/parliament-watch/',['Parliament','Commons','Lords','MOD','scrutiny','defence questions','committees','briefing'],[{title:'Latest Parliament briefing',url:'/observatory/#weekly-briefing'}]),
entry('dis-monitoring','Defence Industrial Strategy Monitoring',2,'tools','Monitoring report','Compare all 77 DIS actions with reviewed implementation evidence, roadmap delivery and the 20 published measures of success. Launch baselines, latest observations and evidence gaps remain distinct.','/dis-toc/monitoring.html',['DIS','industry','strategy','monitoring','implementation','milestones','indicators','SMEs','R&D','exports'],[{title:'Implementation measures and evidence',url:'/dis-toc/implementation-measures.html'},{title:'Policy announcement tracker',url:'/dis-toc/tracker.html'}]),
entry('repository','MOD Evaluation Repository',2,'research','Reference','Find evaluation guidance, methods and evidence for defence policy and programme decisions.','/mod-evaluation-repository/',['methods','value for money','policy']),
entry('test','TEST Tender Evaluation',2,'tools','Interactive tool','Compare tender-evaluation strategies, prices, technical scores, compliance and weighting sensitivity.','/test/',['procurement','bids','tenders'],[{title:'Functional specification',url:'/test-spec/'}]),
entry('knowledge','Defence Economics Knowledge Base',2,'research','Reference','Read source notes and cross-source synthesis on defence spending, procurement, industrial markets and appraisal.','/knowledgebase/defenceeconomics/',['knowledgebase','learning','methods','economics','concept synthesis'],[
 {title:'Explore the Concept Synthesis',url:'/knowledgebase/defenceeconomics/notes/concept-synthesis.html'}
]),
entry('research-library','Defence Economics Research Library',2,'research','Library collection','Browse the defence economics collection and read indexed books and journal articles in the Research Library.','/researchlibrary/collections/defence-economics',['researchlibrary','literature','bibliography','books','journal','articles']),
entry('qed','QED Labs',2,'tools','Methods lab','Explore practical quantitative economics and reproducibility methods.','/qedlabs/',['econometrics','learning','reproducibility']),
entry('industrial','Defence Industrial Market',3,'research','Model','Explore an agent-based reconstruction of defence industrial markets, policy scenarios and simulation results.','/ace/',['industry','simulation','competition'],[{title:'Model explorer (currently unavailable)',url:'/ace-explorer/'}]),
entry('conflict','Game Theory in Defence Economics',3,'research','Guide and simulator','Learn the basic ideas, explore seven canonical models in plain English and see how machine learning and AI can test them. The Conflict Economics Lab includes a guided simulator and research tracker.','/observatory/game-theory/',['Conflict Economics Lab','game theory','simulation','conflict','machine learning','reinforcement learning','alliances','arms races','bargaining','contests','sanctions','papers','reading notes','bibliography'],[{title:'Canonical models',url:'/observatory/game-theory/models.html'},{title:'Papers and reading notes',url:'/observatory/game-theory/reading/'},{title:'Conflict Economics Lab simulator',url:'/conflict-lab/simulator.html'},{title:'Research tracker',url:'/conflict-lab/'}]),
entry('regional','Regional Effects',3,'research','Research','Read technical and policy studies of Barrow, workplace jobs, commuting communities and regional economic outcomes.','/regional-effects/',['Barrow','employment','regional','shipbuilding']),
entry('barrow','Barrow Shipyard Effects Study',3,'research','Research','Explore the contribution analysis of submarine programme expansion in Barrow, with investment timelines and research notebooks.','/regional-effects-v2/',['Barrow','submarines','regional','investment']),
entry('scm','regionalscm',3,'tools','Methods library','Read synthetic-control method assumptions, worked examples, validation and the R function reference.','/regionalscm/',['R','synthetic control','econometrics']),
entry('dis','DIS Theory of Change',3,'tools','Dashboard','Explore a nested theory of change for the Defence Industrial Strategy.','/dis-toc/',['industry','strategy','policy']),
entry('ves','VES Impact Research',3,'research','Research','Read quasi-experimental time-series research on the 2011 redundancy round, headcount and staff outflows.','/ves-impact/',['personnel','employment','impact']),
entry('offsets','Offsets Literature Review',3,'research','Research','Explore the defence offsets literature review, report and related data tools.','/offsets-litreview/',['trade','offsets','industrial cooperation']),
entry('ai','AI and Military Labour Markets',3,'research','Research','Read an evidence synthesis on AI, military tasks, skills, recruitment and retention.','/ai-mil-labour-markets/',['AI','employment','skills'],[{title:'PRISMA flow',url:'/ai-mil-labour-markets/prisma.html'}])
];
catalogue.find(item => item.id === 'military-balance').availability = 'Available through the Mac mini’s local portal.';
catalogue.find(item => item.id === 'industrial').availability = 'The interactive model is currently unavailable. The research manuscript is available.';
catalogue.find(item => item.id === 'scm').availability = 'Documentation is currently unavailable.';
export function filterCatalogue(items, query = '', category = 'All resources') {
 const words = query.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
 return items.filter(item => (category === 'All resources' || item.category === category) && words.every(word => [item.title,item.description,item.category,item.type,...item.tags].join(' ').toLocaleLowerCase().includes(word)));
}
