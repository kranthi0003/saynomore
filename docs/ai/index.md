# Optional AI

AI starts **off**. Detection, flags, reports, templates and reminders work without it. The recommended local option is Ollama. The app makes individual requests you initiate, not background agent runs.

## Run Ollama

From the folder containing the project's Compose file:

```sh
docker compose --profile ai up -d
docker compose exec ollama ollama pull llama3.1:8b
```

Choose **Settings → Optional AI → Ollama**, then save. The bundled service is `http://ollama:11434` from the app container. With a Mac or CLI install and Ollama on the same machine, use `http://localhost:11434` and pull the model there. If Docker Desktop needs the host's Ollama service, try `http://host.docker.internal:11434` and confirm the service permits that connection.

## Bring your own provider

Choose a provider, set a supported model and save its key. These are the app's fallback values, not a guarantee a model is still available:

| Provider | Default base and model | Request path |
| --- | --- | --- |
| Ollama | Configured Ollama URL, `llama3.1:8b` | `/api/chat` |
| OpenAI-compatible | `https://api.openai.com/v1`, `gpt-4o-mini` | `/chat/completions` |
| Anthropic | `https://api.anthropic.com`, `claude-3-5-haiku-latest` | `/v1/messages` |

Enter a **base**, not the complete request URL. Verify the destination before saving. Remove the old key before changing providers; leaving the field blank can preserve it. Keys live in the unencrypted server database. **Remove saved key** clears a stored key.

## What each request contains

| Task | Information in the prompt |
| --- | --- |
| Identify merchants | Each selected statement descriptor, formatted amount and cadence. The system instructions list known service IDs and names. Several merchants may be sent together. |
| Rewrite an email | Service, price and cadence, first date, up to four recent dates and amounts, sample descriptor, findings and the generated template. The template can include the latest descriptor, your saved name and email. API clients can add up to 500 characters of context. |
| Suggest alternatives | Service name, category, formatted price, cadence and region. If unset, region falls back to India for INR, United States for USD or unknown. |

## Consent and limitations

The UI asks the server for a dry run and displays the destination, model and user prompt. **Cancel** closes it without a provider request. **Send** makes a new request with task instructions, prompt and model settings. Cloud requests authenticate with your saved key. The app doesn't send the original statement file. Descriptors themselves may include private details.

Ollama is local only if you control where it runs. Verify the endpoint even if it looks local. The [HTTP API](../api/) exposes both prompts on dry runs; callers must explicitly request a preview. Without `dryRun: true` the API can send immediately.

Check merchant suggestions against receipts and confirm prices with providers. AI can't cancel services, pay bills or send the drafted message.
