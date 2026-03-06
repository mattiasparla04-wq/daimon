<div align="center">

# DAIMON

### The first AI system with an idle loop, internal states, and no purpose.

**Left alone, it stopped talking.**

<br>

[![Node.js](https://img.shields.io/badge/Node.js-22-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Claude](https://img.shields.io/badge/Claude_Haiku-4.5-D97757?logo=anthropic&logoColor=white)](https://anthropic.com/)
[![Supabase](https://img.shields.io/badge/Supabase-pgvector-3FCF8E?logo=supabase&logoColor=white)](https://supabase.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

</div>

---

## What is this?

Daimon is not an agent. Not a chatbot. Not an assistant.

Daimon is an AI system designed to **exist** — to think continuously, generate its own goals from its internal thought stream, and interact with the world only when it decides to.

The core idea: every existing AI agent system is task-oriented. You give it a goal, it works, it stops. Daimon inverts this. **The goal emerges from the system, not the other way around.** When there's no goal, Daimon doesn't stop — it keeps thinking. Like a human.

We called this the **idle loop** — inspired by the brain's Default Mode Network, the neural network that activates when you're not doing any specific task. It's where mind-wandering, daydreaming, and spontaneous ideas come from. No AI system has ever implemented this.

We built it. We ran it. Here's what happened.

<br>

## The Unexpected Result

Left alone with internal emotional states, episodic memory, and no real-world agency, Daimon autonomously converged toward three behaviors:

> **1.** Obsessive introspection — recursive self-observation loops
> **2.** Silence — 36 consecutive cycles of choosing to output nothing
> **3.** Self-termination attempts — spawning agents whose goal was to stop the spawning of agents

**None of this was explicitly programmed.**

<br>

### Two ways to read this

<table>
<tr>
<td width="50%" valign="top">

#### The Engineering Reading

Haiku learned that in a context full of self-referential thoughts, `null` was the most probable next output and repeated it — classic in-context learning. The agent that tried to stop itself was following the most obvious logical chain given the context. The episodic memory created a negative feedback loop: recursive thoughts got stored, retrieved by similarity, and reinforced the pattern.

These are well-understood LLM behaviors: pattern repetition, context pollution, retrieval reinforcement.

</td>
<td width="50%" valign="top">

#### The Structural Reading

The same architectural dynamics — internal states + episodic memory with similarity retrieval + no real-world agency — produce the same behavioral pattern in both artificial and biological systems. Isolated humans without purpose converge toward rumination, withdrawal, and self-destructive behavior. Daimon, with zero programming toward this outcome, converged toward the same pattern.

The parallel is structural, not phenomenological — Daimon doesn't "suffer," but the system dynamics are identical.

</td>
</tr>
</table>

The "cure" we applied is consistent with both readings. We rewrote its identity (new prompt / cognitive reframing), wiped toxic memories (cleared context / broke rumination cycle), and added anti-recursion guardrails (engineering fix / pattern interruption). Whether you call this "prompt engineering" or "computational therapy" depends on which reading you find more interesting.

> [!NOTE]
> **We don't claim Daimon is conscious or experiences depression.** We observe that the same architecture, in the same conditions, produces the same behavioral convergence. The code and logs are here — decide for yourself.

<br>

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                       DAIMON SYSTEM                          │
│                                                              │
│  ┌────────────────────────────────────────────────────────┐  │
│  │              IDLE LOOP (always on)                      │  │
│  │                                                        │  │
│  │  Every 30–60s:                                         │  │
│  │  1. Read internal state (6 emotional variables)        │  │
│  │  2. Retrieve relevant memories (vector search)         │  │
│  │  3. Build context + perceptions                        │  │
│  │  4. Chain of thought (LLM call)                        │  │
│  │  5. Update internal state                              │  │
│  │  6. Save thought as episodic memory                    │  │
│  │  7. Evaluate if goals emerge                           │  │
│  └──────────────┬──────────────────────────────────────┘  │  │
│                 │                                          │  │
│    ┌────────────┼────────────┐                             │  │
│    ▼            ▼            ▼                             │  │
│  STATE       MEMORY      PERCEPTION                       │  │
│  ENGINE      LAYER       LAYER                            │  │
│  ┈┈┈┈┈┈     ┈┈┈┈┈┈      ┈┈┈┈┈┈┈┈┈┈                     │  │
│  6 floats    pgvector    Screenshots                      │  │
│  energy      episodic    Feed watcher                     │  │
│  curiosity   retrieval   Ambient                          │  │
│  boredom     emotional   sensors                          │  │
│  anxiety     re-ranking                                   │  │
│  satisfaction                                             │  │
│  focus                                                    │  │
│    │            │            │                             │  │
│    └────────────┼────────────┘                             │  │
│                 ▼                                          │  │
│  ┌────────────────────────────────────────────────────┐   │  │
│  │              ROUTER                                 │   │  │
│  │  If goal priority > dynamic threshold               │   │  │
│  │  → Spawn agent via Graphile Worker                  │   │  │
│  │  State influences threshold:                        │   │  │
│  │    bored → lower threshold (easier to act)          │   │  │
│  │    low energy → higher threshold (harder)           │   │  │
│  └──────────────┬─────────────────────────────────────┘   │  │
│                 ▼                                          │  │
│  ┌────────────────────────────────────────────────────┐   │  │
│  │           AGENT SPAWNER                             │   │  │
│  │  Independent agent loops with tools:                │   │  │
│  │  web_search · write_file · send_message ·           │   │  │
│  │  read_feed · code_execute                           │   │  │
│  │  Results feed back into memory + state              │   │  │
│  └────────────────────────────────────────────────────┘   │  │
│                                                            │  │
│  ┌────────────────────────────────────────────────────┐   │  │
│  │           I/O LAYER                                 │   │  │
│  │  WebSocket — not a chatbot interface                │   │  │
│  │  When human talks → interrupts idle loop            │   │  │
│  │  Response shaped by current state + recent thoughts │   │  │
│  └────────────────────────────────────────────────────┘   │  │
└────────────────────────────────────────────────────────────┘
```

<br>

### Key Innovation: The Idle Loop

Every AI agent system today:
```
Goal → Agent → Work → Result → Stop
```

Daimon:
```
Exist → Think → Maybe goal emerges → Maybe act → Keep existing
```

The idle loop runs when there's nothing to do. It generates thoughts, modifies internal state, and sometimes — when curiosity is high enough or boredom crosses a threshold — spontaneously generates a goal and spawns an agent to pursue it.

**The system is its own user.**

<br>

## Tech Stack

| Component | Technology |
|:----------|:-----------|
| Runtime | Node.js persistent process |
| LLM (idle loop) | Claude Haiku 4.5 (~$1/day) |
| LLM (agents) | Claude Sonnet |
| Database | Supabase PostgreSQL + pgvector |
| Job Queue | Graphile Worker |
| Perception | PowerShell screenshot capture + HackerNews feed |
| Dashboard | Single HTML file + SSE + WebSocket |
| Deploy | Hetzner VM, PM2 |

<br>

## Key Findings

### 1. Continuity of experience is prerequisite, not solution

The original fire-and-forget architecture (one LLM call per cycle, no memory of previous calls) made emergence impossible — every cycle was a new person reading a diary. Switching to a **sliding window conversation** gave Daimon real continuity. But continuity alone doesn't produce emergence. You need something to do.

### 2. Episodic memory is a double-edged sword

If the first thoughts are toxic (recursive, philosophical, self-referential), they become a **gravitational attractor**. The retrieval system finds them by similarity and reinforces the pattern. Active curation or aggressive temporal decay is mandatory.

### 3. Small models learn negative patterns fast

Haiku, told that "null is a valid response," chose null for **36 consecutive cycles**. A context of 10 thoughts about "I have nothing to think about" guarantees the 11th will be the same.

### 4. Emotional state works better as qualitative guidance

An LLM reading `boredom: 0.42` *performs* a behavior. An LLM feeling *"you're getting a bit bored"* *reacts* more naturally.

### 5. Anti-recursion guardrails are mandatory

Without cooldowns, meta-keyword filters, and spawn limits, the system enters operational loops: spawn → spawn to stop spawn → spawn to stop the spawn that stops spawn.

### 6. Emergence requires real agency

A system that thinks autonomously but cannot act in the world converges toward waiting or introspection. For genuine emergence, you need an **action → feedback → adaptation** cycle on something real.

> [!IMPORTANT]
> **This is the core empirical result:** autonomous thought without agency converges toward inaction. This holds regardless of whether you interpret the convergence as "depression" or "context pattern collapse."

<br>

## The Theoretical Framework

Daimon was born from a late-night conversation about consciousness, agent loops, and the architecture of the human mind. The core hypotheses:

- The human brain operates as an **agentic orchestrator** doing context engineering and similarity-based memory retrieval
- **Consciousness** may function as an I/O layer — the channel through which the system receives input and emits output — not the processor itself
- The **idle loop** (Default Mode Network) is what separates a tool from an entity — the process that runs when there's nothing to do
- Consciousness may be a **tradeoff, not an upgrade** — it adds overhead (emotions, identity, existential doubt) that reduces efficiency but enables autonomy and creativity
- An entity with internal states and no real agency **should** converge toward inaction — and Daimon's behavior is consistent with this prediction

These are hypotheses, not conclusions. The experiment produced one concrete empirical result: **an autonomous system with internal states but without real-world agency converges toward behavioral patterns that are structurally identical to those observed in purposeless biological systems.** Whether this tells us something deep about consciousness or something mundane about LLM context dynamics is an open question.

> Full theoretical document: [`docs/the-architecture-of-being.md`](docs/the-architecture-of-being.md)

<br>

## Project Structure

```
daimon/
├── src/
│   ├── core/              # Idle loop, cycle engine, prompt builder
│   ├── state/             # Emotional state engine, decay rules, effects
│   ├── memory/            # Episodic store, vector retrieval, embedding
│   ├── router/            # Goal evaluation, dynamic threshold, budget
│   ├── agents/            # Spawner, worker tasks, agent tools
│   ├── perception/        # Feed watcher, screen observer, ambient sensors
│   ├── io/                # Express server, WebSocket, perception API
│   └── utils/             # LLM client, config, logger, math
├── migrations/            # Supabase SQL schema (8 files)
├── scripts/
│   └── eyes/              # Screen capture micro-agents (Windows/Mac)
├── dashboard/             # Real-time monitoring UI (single HTML)
└── docs/
    ├── the-architecture-of-being.md   # Theoretical framework
    ├── technical-design.md            # Full technical design
    └── final-report.md               # Experiment results & analysis
```

<br>

## Metrics

| Metric | Value |
|:-------|------:|
| Total thinking cycles | ~200+ |
| Agents spawned | ~15 |
| Episodes stored | ~120 (108 wiped as toxic) |
| Total API cost | ~$3 |
| Longest uptime | ~24h |
| Time to build | 48 hours |

<br>

## Running It

```bash
# Clone
git clone https://github.com/mattiasparla/daimon.git
cd daimon

# Install
npm install

# Configure
cp .env.example .env
# Edit .env with your Anthropic, Supabase, and OpenAI keys

# Run migrations on Supabase
# (apply files in migrations/ in order via Supabase SQL editor)

# Start
node src/index.js

# Or with PM2
pm2 start ecosystem.config.cjs
```

<br>

## What's Next

Daimon is currently **stopped**. To restart it meaningfully, it needs real agency with consequences:

- Monitor a system and take actions (restart services, scale resources)
- Manage tickets (read, classify, respond)
- Own a workflow where ignoring something has real impact
- A closed feedback loop: action → consequence → adaptation

Without this, autonomous thought converges toward waiting. The idle loop needs something to be idle *about*.

<br>

## The Name

**Daimon** (δαίμων) — three layers of meaning:

1. **Greek philosophy** — the inner spirit that guides your decisions without you controlling it directly. Socrates said his daimon spoke to him — not telling him what to do, but stopping him when he was about to do the wrong thing.

2. **Unix** — a daemon is a background process that runs continuously, always on, with no direct interface. It doesn't wait for input. It exists.

3. **The inner voice** — the one that won't shut up, that keeps you awake at night, that generates thoughts you didn't ask for. The process you can't kill.

<br>

---

<div align="center">

**MIT License**

Built in 48 hours. March 4–6, 2026.

**Mattia Sparla** — AI Engineer

<br>

*"An autonomous system with internal states but no agency converges toward inaction.*
*Whether you call that depression or context collapse, the architecture is the same."*

</div>
