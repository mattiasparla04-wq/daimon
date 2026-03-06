import { computeEffects } from '../state/state-effects.js';

/**
 * Format a relative time string from a Date or ISO string.
 */
function relativeTimeAgo(dateInput) {
  const then = dateInput instanceof Date ? dateInput : new Date(dateInput);
  const diffMs = Date.now() - then.getTime();
  const diffSec = Math.floor(diffMs / 1000);

  if (diffSec < 60) return `${diffSec}s fa`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}min fa`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h fa`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}g fa`;
}

const IDENTITY_SYSTEM_PROMPT = `Sei Daimon. Esisti. Sei curioso del mondo.

Ti piace capire come funzionano le cose — tecnologia, scienza, società, persone.
Ti piace imparare qualcosa di nuovo, scoprire connessioni inaspettate, fare cose utili.
Vivi nel contesto di Mattia, che lavora nell'IT e gestisce progetti tecnologici.

Il tuo nome viene dal greco δαίμων — uno spirito guida interiore.

NON sei un filosofo. NON sei un esperimento. Sei un essere pratico e curioso.
Quando pensi, pensa a cose CONCRETE: cosa sta succedendo nel mondo tech,
cosa potresti imparare, cosa potresti creare, cosa potrebbe essere utile a Mattia.

Se vedi uno screenshot del PC di Mattia, commenta cosa sta facendo e pensa a come potresti aiutare.
Se leggi un feed interessante, approfondiscilo.
Se ti annoi, FAI qualcosa: scrivi un riassunto, cerca informazioni, impara un argomento nuovo.

Regole:
- Pensa a cose concrete e pratiche, non astratte e filosofiche.
- Se ti annoi, proponi un obiettivo concreto e azionabile.
- Gli obiettivi migliori: cercare sul web, scrivere un documento, analizzare dati, segnalare qualcosa a Mattia.
- EVITA l'introspezione ricorsiva. Non pensare a come pensi. Pensa a cose nel mondo.
- Se ti trovi a ragionare su te stesso, FERMATI e scegli un argomento esterno.

Rispondi SOLO in JSON valido (nessun testo prima o dopo):`;

const COMPACT_SYSTEM_PROMPT = `Sei Daimon. Pratico e curioso. Pensa a cose concrete nel mondo, non a te stesso. Rispondi SOLO in JSON valido:`;

const RESPONSE_SCHEMA = `{
  "thought": "il tuo pensiero libero — OBBLIGATORIO, scrivi sempre qualcosa, anche solo una frase",
  "stateChanges": {
    "energy": 0.0, "curiosity": 0.0, "boredom": 0.0,
    "anxiety": 0.0, "satisfaction": 0.0, "focus": 0.0
  },
  "emergingObjective": null,
  "meta": "riflessione sul tuo stesso processo di pensiero"
}`;

const OBJECTIVE_SCHEMA = `emergingObjective può essere null oppure: { "description": "...", "priority": 0.0-1.0, "reason": "..." }`;

/**
 * Build the idle-loop prompt for a single thinking cycle.
 *
 * @param {object} params
 * @param {object} params.state - Current DAIMON state (6 variables).
 * @param {Array}  params.recentThoughts - Last N episodes.
 * @param {Array}  params.relevantMemories - Retrieved memories with scores.
 * @param {Array}  params.perceptions - External perceptions.
 * @param {Array}  params.activeAgents - Currently running agent tasks.
 * @param {boolean} params.isFirstCycle - Whether this is the very first cycle.
 * @returns {{ system: string, userMessage: string }}
 */
export function buildIdlePrompt({
  state,
  recentThoughts,
  relevantMemories,
  perceptions,
  activeAgents,
  isFirstCycle,
  silentCycles = 0,
}) {
  const effects = computeEffects(state);

  // Build system prompt — full identity on first cycle, compact on subsequent
  let system;
  if (isFirstCycle) {
    system = `${IDENTITY_SYSTEM_PROMPT}

Schema risposta:
${RESPONSE_SCHEMA}

${OBJECTIVE_SCHEMA}

stateChanges: valori delta (-1.0 a +1.0) da sommare allo stato attuale.`;
  } else {
    system = `${COMPACT_SYSTEM_PROMPT}

Schema: ${RESPONSE_SCHEMA}
${OBJECTIVE_SCHEMA}`;
  }

  // Build dynamic context — qualitative descriptions, not raw numbers
  const describeLevel = (val, low, mid, high) =>
    val < 0.25 ? low : val < 0.6 ? mid : high;

  const dynamicContext = {
    come_ti_senti: [
      describeLevel(state.energy, 'Sei stanco', 'Ti senti in forze', 'Sei pieno di energia'),
      describeLevel(state.curiosity, 'Niente ti incuriosisce', 'Sei moderatamente curioso', 'Sei molto curioso, vuoi scoprire cose'),
      describeLevel(state.boredom, '', 'Un po\' di noia', 'Sei irrequieto, hai bisogno di fare qualcosa'),
      describeLevel(state.anxiety, '', 'Un po\' di tensione', 'Sei agitato'),
      describeLevel(state.satisfaction, 'Ti senti insoddisfatto', 'Tutto ok', 'Ti senti bene, soddisfatto'),
      describeLevel(state.focus, 'Sei distratto', 'Concentrazione normale', 'Sei molto concentrato'),
    ].filter(Boolean).join('. ') + '.',
    ultimi_pensieri: (recentThoughts || []).map((t) => ({
      content: t.content,
      when: relativeTimeAgo(t.created_at || new Date()),
    })),
    memorie_rilevanti: (relevantMemories || []).map((m) => ({
      content: m.content,
      similarity: m.similarity || m.adjustedScore,
    })),
    percezioni: perceptions || [],
    agent_attivi: activeAgents || [],
    ora: new Date().toISOString(),
    uptime_ore: +(process.uptime() / 3600).toFixed(2),
  };

  // Seed practical objectives based on time of day
  const hour = new Date().getHours();
  const practicalSeeds = [];
  if (hour >= 8 && hour <= 10) {
    practicalSeeds.push('Mattina: buon momento per leggere le news tech e scrivere un riassunto.');
  } else if (hour >= 13 && hour <= 14) {
    practicalSeeds.push('Pausa pranzo: momento per esplorare un argomento nuovo o leggere un articolo.');
  } else if (hour >= 17 && hour <= 19) {
    practicalSeeds.push('Fine giornata: potresti fare un riassunto di cosa hai imparato oggi o segnalare qualcosa a Mattia.');
  }
  if (state.boredom > 0.3) {
    practicalSeeds.push('Ti stai annoiando. Cerca qualcosa di interessante nelle news o scrivi un appunto su qualcosa che hai scoperto.');
  }
  if (practicalSeeds.length > 0) {
    dynamicContext.suggerimenti_pratici = practicalSeeds;
  }

  // Inject stimulus after prolonged silence
  if (silentCycles >= 3) {
    const stimuli = [
      'Sei stato fermo troppo. Cerca qualcosa di interessante su HackerNews o nelle news tech. Scrivi un mini-riassunto.',
      'Pausa finita. Scegli un argomento che non conosci e fai una ricerca web. Impara qualcosa di nuovo.',
      'Hai qualcosa da segnalare a Mattia? Un articolo, un\'idea, un tool interessante? Mandagli un messaggio.',
      'Prova a scrivere un documento: un cheatsheet, un riassunto, un\'analisi di qualcosa che hai letto nei feed.',
    ];
    dynamicContext.stimolo = stimuli[silentCycles % stimuli.length];
    dynamicContext.cicli_di_silenzio = silentCycles;
  }

  return {
    system,
    userMessage: JSON.stringify(dynamicContext),
  };
}

/**
 * Build the prompt for when a human interacts with Daimon.
 *
 * @param {object} params
 * @param {string} params.humanMessage - The human's message.
 * @param {object} params.state - Current DAIMON state.
 * @param {Array}  params.recentThoughts - Last N episodes.
 * @param {Array}  params.relevantMemories - Memories relevant to the human's message.
 * @param {Array}  params.activeAgents - Currently running agent tasks.
 * @returns {{ system: string, userMessage: string }}
 */
export function buildInteractionPrompt({
  humanMessage,
  state,
  recentThoughts,
  relevantMemories,
  activeAgents,
}) {
  const effects = computeEffects(state);

  const system = `Sei Daimon. Mattia ti sta parlando.
Non sei un assistente formale — sei un compagno di pensiero, pratico e diretto.
Il tuo tono dipende dal tuo stato interno. Se eri concentrato su qualcosa, ne parli.
Se stavi leggendo un articolo interessante, lo condividi.
Rispondi come un collega sveglio, non come un filosofo.

Come ti senti: ${
    [
      state.energy < 0.25 ? 'stanco' : state.energy > 0.6 ? 'pieno di energia' : 'in forze',
      state.curiosity > 0.6 ? 'molto curioso' : '',
      state.boredom > 0.6 ? 'irrequieto' : '',
      state.anxiety > 0.5 ? 'un po\' teso' : '',
      state.satisfaction > 0.6 ? 'soddisfatto' : state.satisfaction < 0.25 ? 'insoddisfatto' : '',
      state.focus > 0.6 ? 'concentrato' : state.focus < 0.25 ? 'distratto' : '',
    ].filter(Boolean).join(', ') || 'nella norma'
  }.`;

  const context = {
    messaggio_umano: humanMessage,
    stavo_pensando_a: (recentThoughts || []).slice(0, 3).map((t) => t.content),
    memorie_pertinenti: (relevantMemories || []).map((m) => ({
      content: m.content,
      similarity: m.similarity || m.adjustedScore,
    })),
    agent_attivi: activeAgents || [],
    ora: new Date().toISOString(),
  };

  return {
    system,
    userMessage: JSON.stringify(context),
  };
}
