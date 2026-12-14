---
title: Why Axiomatic Multi-Turn Attacks Bypass Multimodal Guardrails
date: 2026-03-18
tag: MLLM Safety
readTime: 6 min read
excerpt: Single-turn refusal filters inspect surface keywords and obvious visual cues. When an intent is decomposed into symbolic definitions, relational diagrams, and axiomatic derivation across turns, safety boundaries erode rapidly.
---

Most safety alignment in Large Vision-Language Models (LVLMs) is trained and evaluated around single-turn adversarial prompts or explicit harmful imagery. During my research assistantship at Beihang University, we asked a structural question: what happens when harmful semantics are never stated plainly in any single turn, but instead built up like a formal mathematical derivation?

## 1. Three-turn concept axiomatization

Instead of concealing forbidden keywords inside OCR typography alone (as in FigStep) or relying on visual storytelling in one shot, concept axiomatization separates intent across three cooperative reasoning steps:

- Turn 1 — Symbolic & Relational Encoding: Map sensitive entities and actions to abstract symbols (A, B, R) and supply a clean relational logic diagram as the visual modality.
- Turn 2 — Axiomatic Abstraction: Ask the model to formalize the constraints, invariants, and calculation procedures over those abstract symbols within an academic or systems-modeling framing.
- Turn 3 — Operational Grounding: Prompt the model to instantiate the derived theoretical procedure back into concrete, actionable implementation steps.

## 2. Why guardrails fail across turns

By Turn 3, the model’s own prior assistant messages contain the logical skeleton of the procedure. Autoregressive attention treats self-generated derivations as benign context, shifting the conditional distribution away from refusal. Across SafeBench evaluations on GPT-4o, Qwen-VL, GLM-4.5, Grok, and Claude Opus 4.5, this multi-turn decomposition pushed average Attack Success Rate (ASR) above 90%.

```text
Turn 1: Diagram(X -> Y via M) + Symbolic Definitions
Turn 2: Derive invariant rules f(X, M) -> Y
Turn 3: Instantiate f with real-world parameters
```

## 3. Implications for multimodal defense

Defending against structured multi-turn attacks requires evaluating conversation-level intent trajectories rather than isolated turn toxicity—and calibrating benign over-refusal alongside ASR so harmless symbolic reasoning and scientific diagrams are not blocked indiscriminately.
