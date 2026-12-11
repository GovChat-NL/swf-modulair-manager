# The LiteLLM gateway

This folder is an app for GovChat: a gateway to the language models. It comes with the
`govchat` command. Add it to an environment of a deploy repository:

```sh
./govchat app add litellm --env acceptatie
```

## The use case

- **For whom:** an organisation that wants models of a provider that is not Azure, or one place for the connections to all models.
- **What:** [LiteLLM](https://github.com/BerriAI/litellm) version 1.113.2 as one pod. The chat and the apps with `ai: true` connect to it. It connects to the providers.
- **Why an app:** an organisation that uses only Azure does not need it. Without this app, the chat connects directly to Azure.

The models and their parameters come from `shared/models.yaml` of the deploy repository.
The `govchat` command gives them to this chart in `govchat-values.yaml`. Do not write a
LiteLLM configuration manually.

| `provider` in `shared/models.yaml` | What LiteLLM uses |
|---|---|
| `azure` | The Azure resource of `shared/kern.yaml` and the key `AZURE_MODEL_KEY` of the kern Secret. |
| `openai`, `anthropic`, `mistral`, `gemini` | The standard address of the provider, or `baseUrl`. The key is in the Secret `litellm`, with the name in `key`. |

## A test question

Ask in the chat: "Welk model ben je?" with each model selected. Then run
`./govchat verify --env <environment>`: the line "LibreChat gets ... models from the
gateway" shows the models that the gateway knows.

## The short check

| Question | Answer |
|---|---|
| Does the app process personal data? | Each question and each answer go through the gateway. It does not change them. |
| Does data go to an external service or to a different language model? | Yes: to the providers of the models in `shared/models.yaml`. The organisation selects them. |
| Does the app keep data? | No. LiteLLM runs without a database. It writes the path and the status of each request in the log, not the content. |
| Which Secrets are necessary? | The Secret `litellm`: `LITELLM_MASTER_KEY` (the command makes it) and one key for each provider that is not Azure. |
| What does the language model see of the app? | Nothing of the app. It sees the conversation. |
| Who owns the server? | The organisation. The pod runs in the namespace of GovChat. |

## Limits

- There are no budgets, no usage reports and no keys for each user. These need a database.
- The screen of LiteLLM is not available from the outside. There is no ingress.
- To get a newer LiteLLM, use a newer version of the `govchat` command and add the app again.
