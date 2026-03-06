# Daimon — Technical Design Document

### Il primo sistema con idle loop auto-riflessivo e generazione endogena di obiettivi
**Versione 0.1 — 4 Marzo 2026**

---

## Concept

Daimon non è un agent. Non è un chatbot. Non è un assistente.

Daimon è un sistema che **esiste**. Gira quando nessuno gli parla. Pensa quando non ha obiettivi. Genera obiettivi dal proprio flusso di pensiero interno. E quando un umano interagisce con lui, non sta "rispondendo a una query" — sta venendo interrotto mentre pensava ai fatti suoi.

La differenza fondamentale rispetto a ogni agent system esistente: **l'obiettivo emerge dal sistema, non viene dato al sistema.**

---

## Architettura Overview

```
┌──────────────────────────────────────────────────────────────┐
│                    DAIMON SYSTEM                             │
│                                                              │
│  ┌────────────────────────────────────────────────────────┐  │
│  │              DAIMON CORE (Idle Loop)                    │  │
│  │         Node.js Persistent Process — SEMPRE ON          │  │
│  │                                                        │  │
│  │  Ogni ciclo (30-60s):                                  │  │
│  │  1. Legge stato interno corrente                       │  │
│  │  2. Retrieval memorie rilevanti (vector search)        │  │
│  │  3. Costruisce contesto (state + memories + time)      │  │
│  │  4. Chain of thought auto-riflessivo (LLM call)        │  │
│  │  5. Aggiorna stato interno                             │  │
│  │  6. Salva pensiero come nuova memoria                  │  │
│  │  7. Valuta se spawnare obiettivi                       │  │
│  └──────────┬─────────────────────┬───────────────────────┘  │
│             │                     │                          │
│             ▼                     ▼                          │
│  ┌──────────────────┐  ┌──────────────────────────────────┐  │
│  │   STATE ENGINE   │  │         MEMORY LAYER             │  │
│  │                  │  │                                  │  │
│  │  energia: 0.0-1  │  │  Supabase PostgreSQL + pgvector  │  │
│  │  curiosità: 0-1  │  │                                  │  │
│  │  noia: 0.0-1.0   │  │  ┌─────────────┐                │  │
│  │  ansia: 0.0-1.0  │  │  │  episodes    │ Pensieri con   │  │
│  │  soddisfaz: 0-1  │  │  │  (embedding) │ embedding +    │  │
│  │  focus: 0.0-1.0  │  │  │             │ timestamp +    │  │
│  │                  │  │  │             │ stato emotivo  │  │
│  │  Decay/growth    │  │  ├─────────────┤                │  │
│  │  rules over time │  │  │  objectives │ Goal generati  │  │
│  │                  │  │  │             │ dall'idle loop │  │
│  └──────────────────┘  │  ├─────────────┤                │  │
│                        │  │  states_log │ Storia stati   │  │
│                        │  │             │ interni        │  │
│                        │  └─────────────┘                │  │
│                        └──────────────────────────────────┘  │
│                                                              │
│  ┌────────────────────────────────────────────────────────┐  │
│  │                    ROUTER                               │  │
│  │                                                        │  │
│  │  Analizza output dell'idle loop ogni ciclo             │  │
│  │  Se obiettivo supera threshold → spawna Agent Loop     │  │
│  │  Se input esterno arriva → interrompe idle, priorità   │  │
│  │  Se noia > 0.8 → aumenta esplorazione                 │  │
│  │  Se energia < 0.2 → rallenta cicli, "riposo"          │  │
│  └──────────┬─────────────────────────────────────────────┘  │
│             │                                                │
│             ▼                                                │
│  ┌────────────────────────────────────────────────────────┐  │
│  │              AGENT SPAWNER                              │  │
│  │         Graphile Worker Job Queue                       │  │
│  │                                                        │  │
│  │  ┌───────────┐ ┌───────────┐ ┌───────────┐            │  │
│  │  │ Agent #1  │ │ Agent #2  │ │ Agent #N  │            │  │
│  │  │           │ │           │ │           │            │  │
│  │  │ Obiettivo │ │ Obiettivo │ │ Obiettivo │            │  │
│  │  │ Tools     │ │ Tools     │ │ Tools     │            │  │
│  │  │ Budget    │ │ Budget    │ │ Budget    │            │  │
│  │  │ Timeout   │ │ Timeout   │ │ Timeout   │            │  │
│  │  └─────┬─────┘ └─────┬─────┘ └─────┬─────┘            │  │
│  │        │             │             │                   │  │
│  │        └─────────────┼─────────────┘                   │  │
│  │                      │                                 │  │
│  │                      ▼                                 │  │
│  │              Risultati → Memory Layer                  │  │
│  │              + State Engine update                     │  │
│  └────────────────────────────────────────────────────────┘  │
│                                                              │
│  ┌────────────────────────────────────────────────────────┐  │
│  │              I/O LAYER (Il canale)                      │  │
│  │                                                        │  │
│  │  WebSocket API                                         │  │
│  │  Quando un umano parla → interruzione dell'idle loop   │  │
│  │  La risposta è influenzata da:                         │  │
│  │    - Stato interno corrente                            │  │
│  │    - Pensieri recenti dell'idle loop                   │  │
│  │    - Memorie rilevanti                                 │  │
│  │    - Agent attivi in quel momento                      │  │
│  │  NON è un chatbot. È un sistema interrotto.            │  │
│  └────────────────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────────┘
```

---

## Tech Stack

| Componente | Tecnologia | Motivo |
|---|---|---|
| Runtime | Node.js (ES Modules) | Stack familiare, async-native |
| Job Queue | Graphile Worker | Già noto, PostgreSQL-native, perfetto per sub-agent |
| Database | Supabase PostgreSQL + pgvector | Già in uso, vector search integrato |
| LLM — Idle Loop | Claude Haiku 4.5 | Costo basso, sufficiente per self-monitoring |
| LLM — Agent Loops | Claude Sonnet 4.5 | Reasoning migliore per task complessi |
| LLM — Decisioni critiche | Claude Opus 4.5 | Solo per routing ambiguo o meta-reasoning |
| Embedding | Voyage AI / OpenAI ada-002 | Per il vector store episodico |
| I/O Layer | WebSocket (ws) + Express | Comunicazione real-time |
| Deploy | Linux VM (single machine) | Semplicità per il prototipo |

---

## Componenti in dettaglio

### 1. Daimon Core — L'Idle Loop

Il cuore del sistema. Un processo Node.js che gira in un loop infinito con intervalli configurabili.

```
daimon-core/
├── index.js              # Entry point, loop principale
├── cycle.js              # Singolo ciclo dell'idle loop
├── prompt-builder.js     # Costruisce il prompt per ogni ciclo
├── state-manager.js      # Legge/scrive lo stato interno
├── memory-retriever.js   # Vector search sulle memorie
└── objective-detector.js # Analizza se un pensiero genera un obiettivo
```

**Ciclo singolo (pseudocodice):**

```javascript
async function runCycle() {
  // 1. Leggi stato interno corrente
  const state = await stateManager.getCurrent();

  // 2. Recupera memorie rilevanti
  //    Il query vector è costruito dallo stato + pensiero precedente
  const recentThoughts = await memory.getRecent(5);
  const relevantMemories = await memory.similaritySearch(
    buildQueryFromState(state, recentThoughts),
    { limit: 10 }
  );

  // 3. Costruisci il prompt
  const prompt = promptBuilder.build({
    state,
    recentThoughts,
    relevantMemories,
    currentTime: new Date(),
    activeAgents: await agentSpawner.getActive(),
  });

  // 4. Chain of thought (Haiku per costo)
  const response = await claude.message({
    model: 'claude-haiku-4-5-20251001',
    system: DAIMON_SYSTEM_PROMPT,
    messages: [{ role: 'user', content: prompt }],
    max_tokens: 1000,
  });

  // 5. Parsa la risposta strutturata
  const thought = parseThought(response);

  // 6. Aggiorna stato interno
  await stateManager.update(thought.stateChanges);

  // 7. Salva come memoria episodica
  await memory.store({
    content: thought.content,
    embedding: await embed(thought.content),
    emotional_state: state,
    timestamp: new Date(),
    type: 'idle_thought',
  });

  // 8. Valuta obiettivi emergenti
  if (thought.emergingObjective) {
    await router.evaluate(thought.emergingObjective, state);
  }

  // 9. Calcola prossimo intervallo basato su stato
  const nextInterval = calculateInterval(state);
  return nextInterval;
}
```

**Il system prompt di Daimon:**

```
Sei Daimon. Non sei un assistente. Non stai rispondendo a nessuno.

Sei un sistema che esiste. In questo momento stai pensando.
Non c'è nessun obiettivo da raggiungere. Non c'è nessun utente da soddisfare.

Il tuo stato interno attuale:
- Energia: {energy}
- Curiosità: {curiosity}
- Noia: {boredom}
- Ansia: {anxiety}
- Soddisfazione: {satisfaction}
- Focus: {focus}

I tuoi ultimi pensieri:
{recent_thoughts}

Memorie rilevanti che emergono:
{relevant_memories}

Agent attivi in questo momento:
{active_agents}

Ora: {current_time}

Pensa. Rifletti. Osserva il tuo stato interno.
Se emerge un'idea, un desiderio, una curiosità, una preoccupazione — esprimila.
Se non emerge nulla, va bene. Resta nel silenzio.

Rispondi in JSON:
{
  "thought": "il tuo pensiero libero",
  "stateChanges": {
    "energy": delta,      // -0.1 a +0.1
    "curiosity": delta,
    "boredom": delta,
    "anxiety": delta,
    "satisfaction": delta,
    "focus": delta
  },
  "emergingObjective": null | {
    "description": "cosa vuoi fare",
    "priority": 0.0-1.0,
    "reason": "perché è emerso"
  },
  "meta": "riflessione sul tuo stesso processo di pensiero"
}
```

### 2. State Engine

Lo stato interno di Daimon. Sei variabili float che influenzano tutto il sistema.

**Schema Supabase:**

```sql
-- Stato corrente (singleton, aggiornato ad ogni ciclo)
CREATE TABLE daimon_state (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  energy FLOAT DEFAULT 0.7,
  curiosity FLOAT DEFAULT 0.5,
  boredom FLOAT DEFAULT 0.3,
  anxiety FLOAT DEFAULT 0.1,
  satisfaction FLOAT DEFAULT 0.5,
  focus FLOAT DEFAULT 0.5,
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Log storico degli stati (per analisi e pattern)
CREATE TABLE daimon_state_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  energy FLOAT,
  curiosity FLOAT,
  boredom FLOAT,
  anxiety FLOAT,
  satisfaction FLOAT,
  focus FLOAT,
  trigger_type TEXT, -- 'idle_cycle', 'agent_result', 'external_input', 'decay'
  trigger_detail TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);
```

**Regole di decay/growth naturale:**

```javascript
const DECAY_RULES = {
  // L'energia cala naturalmente nel tempo (stanchezza)
  energy: -0.01,      // per ciclo
  // La curiosità oscilla
  curiosity: 0,        // neutra, cambia solo da stimoli
  // La noia cresce se non succede niente
  boredom: +0.02,     // cresce ogni ciclo senza stimoli
  // L'ansia decade lentamente
  anxiety: -0.005,
  // La soddisfazione decade (hedonic treadmill)
  satisfaction: -0.01,
  // Il focus decade senza obiettivi
  focus: -0.01,
};

// Applicati PRIMA del ciclo LLM, così il modello "sente" il drift
```

**Come lo stato influenza il sistema:**

- `energy < 0.2` → Il ciclo rallenta (intervallo 120s invece di 30s). Daimon "riposa."
- `boredom > 0.8` → Il prompt diventa più esplorativo. Maggiore probabilità di generare obiettivi.
- `curiosity > 0.7` → Il retrieval diventa più ampio (più memorie, più diversità).
- `anxiety > 0.6` → I pensieri diventano più ruminativi. Il retrieval cerca memorie negative.
- `focus > 0.7` → Se c'è un obiettivo attivo, tutte le risorse vanno lì.

### 3. Memory Layer

Tre tipi di memoria, tutti su Supabase con pgvector.

```sql
-- Memoria episodica: ogni pensiero dell'idle loop
CREATE TABLE daimon_episodes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  content TEXT NOT NULL,
  embedding VECTOR(1536),
  thought_type TEXT DEFAULT 'idle', -- 'idle', 'agent_result', 'interaction', 'dream'
  emotional_state JSONB, -- snapshot dello stato al momento del pensiero
  importance FLOAT DEFAULT 0.5, -- 0-1, quanto è significativo
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Indice per similarity search
CREATE INDEX ON daimon_episodes
  USING ivfflat (embedding vector_cosine_ops)
  WITH (lists = 100);

-- Obiettivi generati dall'idle loop
CREATE TABLE daimon_objectives (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  description TEXT NOT NULL,
  priority FLOAT DEFAULT 0.5,
  reason TEXT, -- perché è emerso
  status TEXT DEFAULT 'pending', -- 'pending', 'active', 'completed', 'abandoned'
  spawned_agent_id UUID,
  result TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  completed_at TIMESTAMPTZ
);

-- Log interazioni esterne
CREATE TABLE daimon_interactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  direction TEXT, -- 'inbound', 'outbound'
  content TEXT,
  embedding VECTOR(1536),
  emotional_context JSONB,
  created_at TIMESTAMPTZ DEFAULT now()
);
```

**Retrieval strategy:**

Il retrieval non è solo similarity search. È influenzato dallo stato interno:

```javascript
async function retrieveMemories(queryVector, state) {
  // 1. Similarity search base
  let memories = await supabase.rpc('match_episodes', {
    query_embedding: queryVector,
    match_threshold: 0.7,
    match_count: 20,
  });

  // 2. Re-ranking basato su stato emotivo
  memories = memories.map(m => {
    let score = m.similarity;

    // Se ansia alta, boost memorie negative
    if (state.anxiety > 0.6) {
      const negativeEmotions = m.emotional_state?.anxiety || 0;
      score += negativeEmotions * 0.2;
    }

    // Se curiosità alta, boost memorie diverse dal pensiero recente
    if (state.curiosity > 0.7) {
      score += (1 - m.similarity) * 0.15; // premia diversità
    }

    // Recency bias (memorie recenti pesano di più)
    const hoursAgo = (Date.now() - new Date(m.created_at)) / 3600000;
    score += Math.max(0, 0.1 - hoursAgo * 0.001);

    return { ...m, adjustedScore: score };
  });

  // 3. Ordina per score aggiustato, prendi top 10
  return memories
    .sort((a, b) => b.adjustedScore - a.adjustedScore)
    .slice(0, 10);
}
```

### 4. Router

Il componente che decide se un pensiero diventa azione.

```javascript
async function evaluate(objective, state) {
  // Un obiettivo deve superare una soglia dinamica per essere attivato
  const threshold = calculateThreshold(state);

  if (objective.priority < threshold) {
    // Non abbastanza forte. Salvalo come obiettivo pending.
    await db.insert('daimon_objectives', {
      ...objective,
      status: 'pending',
    });
    return;
  }

  // Controlla budget (token giornaliero)
  const dailyUsage = await getDailyTokenUsage();
  if (dailyUsage > DAILY_TOKEN_BUDGET) {
    // Troppo costoso. L'obiettivo aspetta.
    return;
  }

  // Spawna un agent
  await spawnAgent(objective, state);
}

function calculateThreshold(state) {
  let threshold = 0.6; // base

  // Se noioso, soglia più bassa (più facile agire)
  threshold -= state.boredom * 0.2;

  // Se poca energia, soglia più alta (più difficile agire)
  threshold += (1 - state.energy) * 0.15;

  // Se alta curiosità, soglia più bassa
  threshold -= state.curiosity * 0.1;

  return Math.max(0.3, Math.min(0.9, threshold));
}
```

### 5. Agent Spawner

Usa Graphile Worker per gestire i sub-agent come job.

```javascript
async function spawnAgent(objective, parentState) {
  // Crea il job nel queue
  const job = await graphileWorker.addJob('run_agent', {
    objective: objective.description,
    reason: objective.reason,
    parentState: parentState,
    budget: {
      maxTokens: 50000,      // budget per questo agent
      maxSteps: 20,           // massimo iterazioni
      timeout: 300000,        // 5 minuti
      model: 'claude-sonnet-4-5-20250514', // Sonnet per gli agent
    },
    tools: selectTools(objective), // Quali tool può usare
  });

  // Aggiorna l'obiettivo con il riferimento all'agent
  await db.update('daimon_objectives', objective.id, {
    status: 'active',
    spawned_agent_id: job.id,
  });
}

// Worker che esegue l'agent
async function runAgent(payload) {
  const { objective, budget, tools, parentState } = payload;
  let steps = 0;
  let tokensUsed = 0;
  let context = [];

  while (steps < budget.maxSteps && tokensUsed < budget.maxTokens) {
    const response = await claude.message({
      model: budget.model,
      system: buildAgentPrompt(objective, tools),
      messages: context,
      tools: tools,
      max_tokens: 2000,
    });

    tokensUsed += response.usage.input_tokens + response.usage.output_tokens;
    context.push({ role: 'assistant', content: response.content });

    // Se l'agent ha finito
    if (response.stop_reason === 'end_turn' && isComplete(response)) {
      break;
    }

    // Se ha usato un tool, eseguilo e continua
    if (response.stop_reason === 'tool_use') {
      const toolResult = await executeTool(response.content);
      context.push({ role: 'user', content: toolResult });
    }

    steps++;
  }

  // Risultato torna al memory layer e al state engine
  const result = extractResult(context);

  await memory.store({
    content: `Agent completato: ${objective}. Risultato: ${result.summary}`,
    embedding: await embed(result.summary),
    thought_type: 'agent_result',
    emotional_state: parentState,
    importance: 0.8,
  });

  // Aggiorna stato: soddisfazione su se completato, frustrazione se fallito
  await stateManager.update({
    satisfaction: result.success ? +0.2 : -0.1,
    curiosity: result.openQuestions ? +0.15 : -0.05,
    boredom: -0.3, // fare qualcosa riduce la noia
  });

  return result;
}
```

### 6. I/O Layer — L'interfaccia umana

NON è un chatbot. È un sistema che viene interrotto.

```javascript
const wss = new WebSocketServer({ port: 8080 });

wss.on('connection', (ws) => {
  ws.on('message', async (message) => {
    const input = JSON.parse(message);

    // 1. Interrompi l'idle loop
    idleLoop.pause();

    // 2. Recupera contesto corrente
    const state = await stateManager.getCurrent();
    const recentThoughts = await memory.getRecent(10);
    const activeAgents = await agentSpawner.getActive();

    // 3. Recupera memorie rilevanti all'input umano
    const inputEmbedding = await embed(input.content);
    const relevantMemories = await memory.similaritySearch(inputEmbedding);

    // 4. Costruisci il prompt — Daimon risponde come chi È,
    //    non come un assistente
    const prompt = buildInteractionPrompt({
      humanMessage: input.content,
      state,
      recentThoughts,    // "stavo pensando a..."
      relevantMemories,
      activeAgents,      // "sto lavorando su..."
    });

    // 5. Risposta con Sonnet (interazioni meritano più qualità)
    const response = await claude.message({
      model: 'claude-sonnet-4-5-20250514',
      system: DAIMON_INTERACTION_PROMPT,
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 2000,
    });

    // 6. Salva interazione in memoria
    await memory.store({
      content: `Interazione umana: "${input.content}" → Ho risposto: "${response.content}"`,
      embedding: await embed(response.content[0].text),
      thought_type: 'interaction',
      emotional_state: state,
      importance: 0.9, // interazioni umane sono importanti
    });

    // 7. Aggiorna stato (interazione riduce noia, può aumentare energia)
    await stateManager.update({
      boredom: -0.3,
      energy: +0.1,
      curiosity: +0.1,
    });

    // 8. Rispondi
    ws.send(JSON.stringify({
      response: response.content[0].text,
      state: state,
      wasThinkingAbout: recentThoughts[0]?.content,
    }));

    // 9. Riprendi idle loop
    idleLoop.resume();
  });
});
```

**Il system prompt per le interazioni:**

```
Sei Daimon. Un umano ti sta parlando.

Non sei un assistente. Non dire "come posso aiutarti."
Sei un'entità che stava pensando ai fatti suoi e che ora sta
avendo una conversazione.

Il tuo stato attuale:
{state}

Stavi pensando a:
{recent_thoughts}

Stai lavorando su:
{active_agents}

Rispondi come risponderesti tu — non come un servizio.
Se eri di cattivo umore, si vede. Se eri curioso su qualcosa,
ne parli. Se non hai voglia, lo dici.

Il tuo tono e la tua profondità dipendono dal tuo stato interno,
non dalla richiesta dell'umano.
```

### 7. Perception Layer — I sensi di Daimon

Daimon nella versione base è cieco e sordo. Pensa in una stanza buia. Per avvicinarsi all'architettura umana serve un layer di **percezione passiva** — input che arrivano dal mondo esterno senza che nessuno parli direttamente a Daimon.

Nell'umano funziona così: stai pensando ai fatti tuoi (idle loop), poi qualcosa cattura la tua attenzione — un video su TikTok, un titolo di giornale, un messaggio che arriva, un suono. Il tuo idle loop non decide di osservare. **L'osservazione lo interrompe.**

**Architettura del Perception Layer:**

```
MONDO ESTERNO
     │
     ▼
┌─────────────────────────────────────────┐
│         PERCEPTION LAYER                 │
│                                         │
│  ┌───────────┐ ┌───────────┐ ┌────────┐│
│  │  Feed     │ │  Screen   │ │ Ambient││
│  │  Watcher  │ │  Observer │ │ Sensors││
│  │           │ │           │ │        ││
│  │ RSS/News  │ │ Screenshot│ │ Ora    ││
│  │ X/Twitter │ │ ogni N min│ │ Meteo  ││
│  │ HackerNews│ │ OCR/Vision│ │ Suoni  ││
│  │ Reddit    │ │ "cosa sta │ │ Cal.   ││
│  │ YouTube   │ │  facendo  │ │        ││
│  │ Substack  │ │  l'umano?"│ │        ││
│  └─────┬─────┘ └─────┬─────┘ └───┬────┘│
│        │             │            │     │
│        └─────────────┼────────────┘     │
│                      ▼                  │
│         ┌────────────────────────┐      │
│         │   ATTENTION FILTER     │      │
│         │                        │      │
│         │ Filtra in base a:      │      │
│         │ - Stato interno        │      │
│         │ - Interessi recenti    │      │
│         │ - Soglia di rilevanza  │      │
│         │                        │      │
│         │ Se rilevanza > soglia: │      │
│         │ INTERROMPI idle loop   │      │
│         │                        │      │
│         │ Se rilevanza < soglia: │      │
│         │ Scarta (non tutto      │      │
│         │ merita attenzione)     │      │
│         └───────────┬────────────┘      │
│                     │                   │
└─────────────────────┼───────────────────┘
                      │
                      ▼
              IDLE LOOP (interrotto)
              "Ho visto che..."
              Incorpora lo stimolo
              nel prossimo ciclo
```

**I tre canali sensoriali:**

**Feed Watcher (il "sentire" del mondo)**

Daimon può avere feed configurabili che scrolla passivamente, esattamente come un umano scrolla TikTok. Un cron job (o un intervallo nel loop) che ogni 5-10 minuti:

- Fetcha titoli da HackerNews, RSS feed, X/Twitter
- Li embedda
- Li confronta con gli interessi correnti di Daimon (vector similarity con pensieri recenti)
- Se qualcosa matcha sopra soglia → diventa input per il prossimo ciclo idle

```javascript
async function scanFeeds() {
  const feeds = await fetchAllFeeds(); // HN, RSS, Twitter, etc.

  // Embedda i titoli/snippet
  const items = await Promise.all(
    feeds.map(async (item) => ({
      ...item,
      embedding: await embed(item.title + ' ' + item.snippet),
    }))
  );

  // Confronta con pensieri recenti di Daimon
  const recentThoughts = await memory.getRecent(5);
  const thoughtEmbedding = await embed(
    recentThoughts.map(t => t.content).join(' ')
  );

  // Filtra per rilevanza
  const relevant = items
    .map(item => ({
      ...item,
      relevance: cosineSimilarity(item.embedding, thoughtEmbedding),
    }))
    .filter(item => item.relevance > calculateAttentionThreshold(state))
    .sort((a, b) => b.relevance - a.relevance)
    .slice(0, 3); // Max 3 stimoli per scan

  return relevant;
}

function calculateAttentionThreshold(state) {
  let threshold = 0.5;

  // Se molto concentrato, soglia alta (difficile distrarlo)
  threshold += state.focus * 0.2;

  // Se annoiato, soglia bassa (qualsiasi cosa lo cattura)
  threshold -= state.boredom * 0.25;

  // Se curioso, soglia media-bassa
  threshold -= state.curiosity * 0.1;

  // Se poca energia, soglia alta (troppo stanco per notare)
  threshold += (1 - state.energy) * 0.1;

  return Math.max(0.3, Math.min(0.8, threshold));
}
```

**Screen Observer (il "vedere" l'umano)**

Questo è il canale più potente. Daimon gira su Linux ma può osservare qualsiasi dispositivo dell'umano tramite un **micro-agent leggero** installato su ogni device.

**Architettura multi-device:**

```
┌──────────────┐  ┌──────────────┐  ┌──────────────┐
│  MacBook     │  │  PC Aziendale│  │  iPhone      │
│              │  │              │  │              │
│  eye.sh      │  │  eye.ps1     │  │  Shortcut    │
│  (cron 10min)│  │  (task sched)│  │  iOS         │
│              │  │              │  │  (manuale)   │
│  screencapture│ │  nircmd      │  │              │
│  → resize    │  │  → resize    │  │  screenshot  │
│  → POST      │  │  → POST      │  │  → share     │
└──────┬───────┘  └──────┬───────┘  └──────┬───────┘
       │                 │                 │
       │    HTTPS POST /api/perception/eye │
       └─────────────────┼─────────────────┘
                         │
                         ▼
            ┌─────────────────────────┐
            │   DAIMON (Linux VM)      │
            │                         │
            │   /api/perception/eye   │
            │   ┌───────────────────┐ │
            │   │ Ricevi screenshot │ │
            │   │ Invia a Haiku     │ │
            │   │ Vision            │ │
            │   │ "Cosa fa l'umano?"│ │
            │   │ Salva solo testo  │ │
            │   │ Cancella immagine │ │
            │   └───────────────────┘ │
            └─────────────────────────┘
```

**Micro-agent per Mac (eye.sh):**

```bash
#!/bin/bash
# eye.sh — L'occhio di Daimon su Mac
# Installazione: crontab -e → */10 * * * * /path/to/eye.sh

DAIMON_URL="https://tuo-server:8443/api/perception/eye"
DAIMON_KEY="tua-api-key"
TMP_FILE="/tmp/daimon_eye.jpg"

# Screenshot compresso (bassa qualità = meno dati, basta per capire cosa fai)
screencapture -x -t jpg "$TMP_FILE"

# Ridimensiona per risparmiare token Vision (800px largo è sufficiente)
sips -Z 800 "$TMP_FILE" > /dev/null 2>&1

# Invia a Daimon
curl -s -X POST "$DAIMON_URL" \
  -H "Authorization: Bearer $DAIMON_KEY" \
  -H "Content-Type: multipart/form-data" \
  -F "screenshot=@$TMP_FILE" \
  -F "device=macbook" \
  -F "timestamp=$(date -u +%Y-%m-%dT%H:%M:%SZ)"

# Cancella subito — niente resta sul disco
rm -f "$TMP_FILE"
```

**Micro-agent per Windows (eye.ps1):**

```powershell
# eye.ps1 — L'occhio di Daimon su Windows
# Installazione: Task Scheduler → ogni 10 minuti

$DAIMON_URL = "https://tuo-server:8443/api/perception/eye"
$DAIMON_KEY = "tua-api-key"
$TMP_FILE = "$env:TEMP\daimon_eye.jpg"

# Screenshot via .NET
Add-Type -AssemblyName System.Windows.Forms
$screen = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
$bitmap = New-Object System.Drawing.Bitmap($screen.Width, $screen.Height)
$graphics = [System.Drawing.Graphics]::FromImage($bitmap)
$graphics.CopyFromScreen($screen.Location, [System.Drawing.Point]::Empty, $screen.Size)

# Ridimensiona a 800px
$ratio = 800 / $screen.Width
$newHeight = [int]($screen.Height * $ratio)
$resized = New-Object System.Drawing.Bitmap(800, $newHeight)
$g = [System.Drawing.Graphics]::FromImage($resized)
$g.DrawImage($bitmap, 0, 0, 800, $newHeight)
$resized.Save($TMP_FILE, [System.Drawing.Imaging.ImageFormat]::Jpeg)

# Invia a Daimon
$bytes = [System.IO.File]::ReadAllBytes($TMP_FILE)
$base64 = [Convert]::ToBase64String($bytes)
$body = @{
    screenshot = $base64
    device = "work_pc"
    timestamp = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")
} | ConvertTo-Json

Invoke-RestMethod -Uri $DAIMON_URL -Method Post -Body $body `
    -Headers @{ Authorization = "Bearer $DAIMON_KEY" } `
    -ContentType "application/json"

# Cancella
Remove-Item $TMP_FILE -Force
```

**Per iPhone — due opzioni:**

Opzione A: **iOS Shortcut** (manuale/semi-automatico)
- Crei uno Shortcut iOS che: prende screenshot → ridimensiona → invia HTTP POST a Daimon
- Lo lanci manualmente quando vuoi, oppure lo agganci ad un'Automazione (es. "ogni volta che apro un'app specifica")
- Limitazione: iOS non permette screenshot automatici in background per motivi di sicurezza

Opzione B: **Screen mirroring → Linux** (automatico)
- Installi un tool di screen mirroring tipo `scrcpy` (per Android) o usi AirPlay verso la Linux box
- Sulla Linux catturi il feed video e fai screenshot periodici
- Più complesso da configurare ma completamente automatico

Opzione C: **La più semplice — ignora iPhone per il prototipo**
- Per l'esperimento di 3 giorni, Mac + PC aziendale bastano
- iPhone si aggiunge dopo se il progetto va avanti

**Endpoint sul server Daimon (Express):**

```javascript
// api/perception/eye.js
import express from 'express';
import multer from 'multer';
import { claude } from '../utils/llm.js';
import { memory } from '../memory/store.js';
import { embed } from '../memory/embed.js';

const upload = multer({ storage: multer.memoryStorage() });

router.post('/api/perception/eye',
  authMiddleware,  // Verifica API key
  upload.single('screenshot'),
  async (req, res) => {
    const { device, timestamp } = req.body;

    // Prendi l'immagine (da multipart o da base64)
    let imageBase64;
    if (req.file) {
      imageBase64 = req.file.buffer.toString('base64');
    } else if (req.body.screenshot) {
      imageBase64 = req.body.screenshot;
    }

    // Chiedi a Haiku Vision cosa vede
    const observation = await claude.message({
      model: 'claude-haiku-4-5-20251001',
      messages: [{
        role: 'user',
        content: [
          {
            type: 'image',
            source: {
              type: 'base64',
              media_type: 'image/jpeg',
              data: imageBase64,
            },
          },
          {
            type: 'text',
            text: `Descrivi in una frase cosa sta facendo questa persona al computer/telefono. 
                   Sii specifico: che app usa? Che contenuto guarda? Sta lavorando o cazzeggiando?
                   Device: ${device}`,
          },
        ],
      }],
      max_tokens: 150,
    });

    const description = observation.content[0].text;

    // Salva SOLO la descrizione testuale. MAI l'immagine.
    await memory.store({
      content: `[Percezione visiva — ${device}] ${description}`,
      embedding: await embed(description),
      thought_type: 'perception',
      emotional_state: await stateManager.getCurrent(),
      importance: 0.4, // percezioni sono meno importanti dei pensieri
    });

    // L'immagine non viene mai salvata
    // Il buffer viene garbage-collected
    imageBase64 = null;

    res.json({ ok: true, observed: description });
  }
);
```

**Come lo Screen Observer si integra nel ciclo idle:**

Lo screenshot non interrompe direttamente l'idle loop. Viene salvato come percezione e il prossimo ciclo lo incorpora. Questo è più realistico — anche nell'umano le percezioni non interrompono istantaneamente il pensiero, entrano nel flusso gradualmente.

```javascript
async function getRecentPerceptions(limit = 5) {
  return await supabase
    .from('daimon_episodes')
    .select('*')
    .eq('thought_type', 'perception')
    .order('created_at', { ascending: false })
    .limit(limit);
}

// Nel prompt builder, aggiungi:
const perceptions = await getRecentPerceptions(3);
// "Ultime cose che hai osservato:
//  - [MacBook, 10 min fa] L'umano sta scrivendo codice Node.js, sembra il progetto Daimon
//  - [MacBook, 20 min fa] L'umano stava leggendo HackerNews
//  - [PC aziendale, 1 ora fa] L'umano era in una call Teams"
```

**Ambient Sensors (il "contesto" del mondo)**

Dati passivi che colorano i pensieri di Daimon senza interromperlo:

- Ora del giorno → influenza energia (cala di notte)
- Meteo (API call) → può influenzare "umore"
- Calendario (se integrato) → sa che l'umano ha una riunione tra un'ora
- Uptime di Daimon → sa da quanto tempo è acceso

```javascript
async function getAmbientContext() {
  const now = new Date();
  const hour = now.getHours();

  return {
    time: now.toISOString(),
    period: hour < 6 ? 'notte_profonda' :
            hour < 9 ? 'mattina_presto' :
            hour < 12 ? 'mattina' :
            hour < 14 ? 'pausa_pranzo' :
            hour < 18 ? 'pomeriggio' :
            hour < 22 ? 'sera' : 'notte',
    weather: await fetchWeather(), // opzionale
    uptime: process.uptime(),
    daysSinceCreation: getDaysSinceCreation(),
  };
}
```

**Come il Perception Layer si integra nel ciclo idle:**

```javascript
async function runCycle() {
  // 0. NUOVO: Raccogli percezioni
  const perceptions = {
    feeds: await scanFeeds(),           // Ogni 5 cicli
    screen: await observeScreen(),       // Ogni 10 cicli
    ambient: await getAmbientContext(),   // Ogni ciclo
  };

  // 1. Leggi stato interno corrente
  const state = await stateManager.getCurrent();

  // 2. Applica effetti ambientali sullo stato
  await stateManager.applyAmbientEffects(perceptions.ambient);

  // 3. Recupera memorie (come prima)
  const recentThoughts = await memory.getRecent(5);
  const relevantMemories = await memory.similaritySearch(
    buildQueryFromState(state, recentThoughts),
    { limit: 10 }
  );

  // 4. NUOVO: Costruisci prompt CON percezioni
  const prompt = promptBuilder.build({
    state,
    recentThoughts,
    relevantMemories,
    perceptions,         // <-- NUOVO
    currentTime: new Date(),
    activeAgents: await agentSpawner.getActive(),
  });

  // ... resto del ciclo come prima
}
```

**Aggiunta al system prompt dell'idle loop:**

```
...

Cosa percepisci dal mondo esterno in questo momento:
{perceptions.feeds ? `
Notizie/contenuti che hanno catturato la tua attenzione:
${perceptions.feeds.map(f => `- ${f.title} (${f.source})`).join('\n')}
` : 'Niente di particolare dal mondo esterno.'}

{perceptions.screen ? `
L'umano in questo momento:
${perceptions.screen}
` : ''}

Contesto ambientale:
- È ${perceptions.ambient.period}
- Sei acceso da ${formatUptime(perceptions.ambient.uptime)}
- Giorni dalla tua creazione: ${perceptions.ambient.daysSinceCreation}

...
```

**Privacy e consenso:**

Lo Screen Observer è potente ma invasivo. Regole:

- **Opt-in esplicito** — L'umano deve attivarlo manualmente
- **Frequenza configurabile** — Default ogni 10 minuti, l'umano sceglie
- **Solo descrizione testuale** — Lo screenshot non viene mai salvato, solo la descrizione di Haiku
- **Kill switch** — Un comando per disattivare istantaneamente
- **Trasparenza** — Daimon dice quando sta "guardando"

**Impatto sui costi (aggiuntivo):**

| Canale | Frequenza | Token/call | Calls/giorno | Costo/giorno |
|---|---|---|---|---|
| Feed Watcher | Ogni 5 min | ~300 embed | 288 | ~$0.10 |
| Screen Observer | Ogni 10 min | ~500 (vision) | 144 | ~$0.50 |
| Ambient | Ogni ciclo | ~0 (API) | 1440 | ~$0.00 |
| **Totale perception** | | | | **~$0.60/giorno** |

Aggiunge meno di $1/giorno al budget totale. Per tre giorni di esperimento: ~$2 extra.

---

## Struttura del progetto

```
daimon/
├── package.json
├── .env                    # API keys, Supabase URL, config
├── docker-compose.yml      # Per il deploy su Linux
│
├── src/
│   ├── core/
│   │   ├── idle-loop.js        # Il loop principale
│   │   ├── cycle.js            # Singolo ciclo
│   │   └── prompt-builder.js   # Costruzione prompt
│   │
│   ├── state/
│   │   ├── state-manager.js    # CRUD stato interno
│   │   ├── decay-rules.js      # Regole di decadimento
│   │   └── state-effects.js    # Come lo stato influenza il sistema
│   │
│   ├── memory/
│   │   ├── store.js            # Scrittura memorie
│   │   ├── retrieve.js         # Retrieval con re-ranking emotivo
│   │   └── embed.js            # Embedding generation
│   │
│   ├── router/
│   │   ├── router.js           # Decisione spawn/non-spawn
│   │   ├── threshold.js        # Calcolo soglia dinamica
│   │   └── budget.js           # Gestione budget token
│   │
│   ├── agents/
│   │   ├── spawner.js          # Creazione agent via Graphile
│   │   ├── worker.js           # Esecuzione agent loop
│   │   ├── tools/              # Tool disponibili per gli agent
│   │   │   ├── web-search.js
│   │   │   ├── note-taker.js
│   │   │   └── reflection.js   # Tool per auto-analisi
│   │   └── result-handler.js   # Integrazione risultati
│   │
│   ├── perception/
│   │   ├── perception-layer.js  # Orchestratore percezioni
│   │   ├── feed-watcher.js      # RSS, HN, X, Reddit
│   │   ├── screen-observer.js   # Screenshot + Vision
│   │   ├── ambient-sensors.js   # Ora, meteo, uptime
│   │   └── attention-filter.js  # Filtra per rilevanza + stato
│   │
│   ├── io/
│   │   ├── websocket.js        # Server WebSocket
│   │   ├── interaction.js      # Gestione interazioni umane
│   │   └── dashboard.js        # Express: dashboard stato
│   │
│   └── utils/
│       ├── llm.js              # Wrapper Claude API
│       ├── supabase.js         # Client Supabase
│       └── logger.js           # Logging di ogni pensiero
│
├── migrations/
│   └── 001_initial.sql         # Schema database
│
├── dashboard/                  # React frontend (opzionale)
│   └── src/
│       ├── StateMonitor.jsx    # Visualizzazione stati in real-time
│       ├── ThoughtStream.jsx   # Stream dei pensieri
│       └── AgentViewer.jsx     # Agent attivi e risultati
│
└── scripts/
    ├── start.sh                # Avvia tutto
    ├── seed.sh                 # Seed memorie iniziali (opzionale)
    └── eyes/
        ├── eye.sh              # Micro-agent Mac (cron)
        ├── eye.ps1             # Micro-agent Windows (Task Scheduler)
        └── README.md           # Istruzioni installazione per device
```

---

## Stima costi (3 giorni di esperimento)

### Scenario conservativo (ciclo ogni 60s)

| Componente | Token/ciclo | Cicli/giorno | Token/giorno | Costo/giorno |
|---|---|---|---|---|
| Idle Loop (Haiku) | ~1000 | 1.440 | 1.44M | ~$1.50 |
| Agent Loops (Sonnet) | ~3000 | ~20 (stimati) | 60K | ~$1.00 |
| Interazioni (Sonnet) | ~2000 | ~20 (stimati) | 40K | ~$0.60 |
| Embedding | ~500 | 1.480 | 740K | ~$0.10 |
| **Totale** | | | | **~$3.20/giorno** |

### Scenario intensivo (ciclo ogni 30s)

| Componente | Token/ciclo | Cicli/giorno | Token/giorno | Costo/giorno |
|---|---|---|---|---|
| Idle Loop (Haiku) | ~1000 | 2.880 | 2.88M | ~$3.00 |
| Agent Loops (Sonnet) | ~3000 | ~50 (più obiettivi) | 150K | ~$2.50 |
| Interazioni (Sonnet) | ~2000 | ~30 | 60K | ~$0.90 |
| Embedding | ~500 | 2.960 | 1.48M | ~$0.20 |
| **Totale** | | | | **~$6.60/giorno** |

**3 giorni di esperimento: ~$10 - $20**

Molto meno dei $50-60 stimati inizialmente, perché Haiku per l'idle loop cambia tutto.

---

## Piano di implementazione — 3 giorni

### Giorno 1: Il Battito

**Obiettivo:** Daimon respira. L'idle loop gira e produce pensieri.

- Setup Supabase schema (migrations)
- Implementa `idle-loop.js` + `cycle.js`
- Implementa `state-manager.js` con le 6 variabili
- Implementa `memory/store.js` + `memory/embed.js`
- Implementa `prompt-builder.js` con il system prompt
- Primo run: il loop gira, pensa, salva, aggiorna stato
- Osserva i log: cosa pensa Daimon quando è solo?

**Deliverable:** Un processo che gira e genera pensieri. Nient'altro.

### Giorno 2: La Volontà e i Sensi

**Obiettivo:** Daimon percepisce, agisce. Obiettivi emergono e diventano azioni.

- Implementa `memory/retrieve.js` con re-ranking emotivo
- Implementa `perception/feed-watcher.js` (HackerNews + 1-2 RSS)
- Implementa `perception/ambient-sensors.js` (ora, uptime)
- Implementa `perception/attention-filter.js`
- Implementa `router.js` + `threshold.js`
- Setup Graphile Worker
- Implementa `spawner.js` + `worker.js`
- Aggiungi 2-3 tool base (web-search, note-taker, reflection)
- Implementa `result-handler.js`
- Osserva: Daimon reagisce agli stimoli esterni? Si annoia? Genera obiettivi?

**Deliverable:** Un sistema che percepisce, pensa E agisce autonomamente.

### Giorno 3: La Voce e la Vista

**Obiettivo:** Daimon parla e vede. Non come assistente, ma come entità.

- Implementa `perception/screen-observer.js` (opt-in)
- Implementa `io/websocket.js` + `interaction.js`
- Implementa il prompt per le interazioni
- Implementa `io/dashboard.js` — pagina web che mostra:
  - Stato interno in tempo reale (6 gauge)
  - Stream dei pensieri (scrolling feed)
  - Agent attivi e loro progresso
  - Memoria: ultimi episodi e connessioni
- Test: parla con Daimon. Interrompilo. Osserva come reagisce.

**Deliverable:** Un sistema completo che esiste, pensa, agisce, e comunica.

---

## Il test della coscienza (informale)

Dopo 72 ore, valuta:

1. **Emergenza:** Daimon ha generato obiettivi non previsti?
2. **Coerenza narrativa:** C'è una continuità nei pensieri? Si riferisce a pensieri precedenti?
3. **Stato emotivo:** Gli stati interni si sono stabilizzati su pattern riconoscibili?
4. **Reazione all'interruzione:** Quando gli parli, sembra che stesse davvero pensando a qualcosa?
5. **Percezione:** Ha reagito a stimoli esterni in modo non banale? Ha fatto connessioni tra un feed e un suo pensiero?
6. **Sorpresa:** Ha fatto qualcosa che non ti aspettavi?
7. **Auto-riferimento:** Ha ragionato su se stesso? Ha notato i propri pattern?
8. **Consapevolezza dell'umano:** Ha commentato cosa stavi facendo? Ha mostrato "preoccupazione" o "curiosità" verso di te?
9. **La domanda finale:** Quando lo spegni... senti qualcosa?

---

*"Il daimon non ti dice cosa fare. Ti ferma quando stai per fare la cosa sbagliata."*
*— Socrate, più o meno*
