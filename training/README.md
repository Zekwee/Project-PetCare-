# Paw AI Fine-Tuning

Pipeline for the thesis fine-tuning requirement — LoRA adapter on a 3B
instruct model, exported to GGUF and served via Ollama's OpenAI-compatible
endpoint so the backend needs zero code changes.

## Files

- `generate_dataset.php` — builds `dataset.jsonl` (~106 curated examples in
  Paw's voice across greetings, feeding, schedules, records, safety
  refusals, app usage, household, medication, gamification, edge cases).
- `export_conversations.php` — exports real `assistant_messages` turns to
  `real_conversations.jsonl` (run via `php artisan tinker` from
  `Pet_Care-backend/`), merged by the generator.
- `train_paw_lora.ipynb` — Google Colab notebook (free T4 GPU): Unsloth
  LoRA on `Llama-3.2-3B-Instruct`, then GGUF export.
- `dataset.jsonl` — generated output (committed for the paper).

## Steps

```bash
# 1. (optional) export real convos — merge happens automatically
cd Pet_Care-backend && php artisan tinker ../training/export_conversations.php

# 2. build the dataset
php ../training/generate_dataset.php

# 3. open train_paw_lora.ipynb in Colab (T4 runtime), upload dataset.jsonl,
#    run all cells, download the GGUF

# 4. import into Ollama
ollama create paw-ai-lora -f Modelfile   # Modelfile: FROM ./<file>.gguf

# 5. point the backend at it
# ASSISTANT_BASE_URL=http://localhost:11434/v1
# ASSISTANT_MODEL=paw-ai-lora
# ASSISTANT_API_KEY=ollama
```
