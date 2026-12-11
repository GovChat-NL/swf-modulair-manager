# The app contract, version 2 (draft)

This document tells you what an app must contain, so that an organisation can add it to
GovChat. The `govchat` command does the checks.

**Status:** draft of 27 November 2026. Not approved yet.

## The repository of an app

| Part | Required | Function |
|---|---|---|
| `app.yaml` in the top folder | Yes | Tells GovChat what the app is. It is the same for each organisation. |
| `README.md` | Yes | Contains the use case and the short check (see below). |
| A Helm chart | No | Only for an app that needs more than one container, a scheduled job or storage. |

A version is a tag `vX.Y.Z`. The tag is the same as `version` in `app.yaml`. A tag does
not change after it is made.

To start a new app, run `./govchat app new <name>`.

## `app.yaml`

The smallest app:

```yaml
name: time
version: 2.0.0
contract: v2
title: "Datum en tijd"
kern: ">=0.2.0 <1.0.0"
image: docker.io/theo01/mcp-time:0.4.0@sha256:68f2...
args: ["--transport", "stream", "--address", "http://0.0.0.0:8080/mcp"]
```

All fields:

| Field | Required | Function |
|---|---|---|
| `name` | Yes | Lower-case letters, digits and hyphens. It is also the name of the Service and of the tool in the chat. |
| `version` | Yes | A full version, the same as the tag without the `v`. |
| `contract` | Yes | `v2`. |
| `title` | Yes | The name that a user sees. Only letters, digits, spaces, hyphens and apostrophes. The first character must be a letter or a digit. |
| `kern` | Yes | The versions of the kern that the app operates with. |
| `description` | No | One sentence for an administrator. |
| `image` | No | The container image of the MCP server, with a fixed version. Use a digest for a release. |
| `command`, `args` | No | The command and the arguments of the container. |
| `port` | No | The port of the server. Default: `8080`. |
| `path` | No | The path of the MCP endpoint. Default: `/mcp`. |
| `mcp` | No | `false` if the app does not give tools to the chat. Default: `true` if there is an image or a chart. |
| `pinned` | No | `true`: each assistant has the tools, and the user sees no menu. Default: `true`. |
| `env` | No | Fixed environment variables. |
| `config` | No | Settings that an organisation gives. See below. |
| `secrets` | No | A list of keys of the Secret with the name of the app. Names only, no values. |
| `egress` | No | `none`: the app cannot connect to other systems. `internet`: the app can connect to the internet on port 443. Default: `none`. |
| `resources` | No | The CPU and memory of the container. |
| `requires` | No | Other apps that are necessary: `{ time: ">=2.0.0 <3.0.0" }`. |
| `assistants` | No | Added assistants, in the `modelSpecs` structure of LibreChat. |
| `chart` | No | A folder in the repository with a Helm chart. Do not use `image` and `chart` together. |
| `ai` | No | `true`: the app uses the language models through the gateway. See below. Default: `false`. |
| `gateway` | No | The app is a gateway to the language models. See below. |

### Settings

```yaml
config:
  API_URL: { required: true, description: "The address of the API." }
  LANGUAGE: { default: "nl", description: "The language of the answers." }
```

The organisation writes the values in `<environment>/apps/<name>/settings.yaml`, below
`config:`. The names are upper-case. For an app with an image, each setting becomes an
environment variable of the container. For an app with a chart, the chart gets the file
as Helm values (`.Values.config.API_URL`).

### Secrets

```yaml
secrets: [API_KEY]
```

The administrator creates the Secret with `API_KEY=... ./govchat secrets --env <environment>`.
The Secret has the name of the app. For an app with an image, each key becomes an
environment variable of the container.

## An app that uses the language models

```yaml
ai: true
```

The app does not get a key of a provider. It connects to the gateway of the environment.
Thus the environment must have a gateway. If it does not, the command stops.

For an app with an image, the command gives these environment variables:

| Variable | Content |
|---|---|
| `AI_BASE_URL` | The address of the gateway. The API is compatible with OpenAI: `POST <AI_BASE_URL>/chat/completions`. |
| `AI_API_KEY` | The key of the gateway, from the Secret of the gateway. Send it as `Authorization: Bearer <key>`. |
| `AI_MODEL` | The name of the default model of the organisation. Use it as `model` in the request. |

The NetworkPolicy of the app permits the connection to the gateway and to DNS. All other
connections in the cluster stay closed. The gateway accepts the connection of the app.
In the first seconds after the start of the pod, the connection can fail. Try again.

For an app with a chart, the command writes the same data in `govchat-values.yaml`, as
Helm values: `.Values.govchat.ai.baseUrl`, `.Values.govchat.ai.model` and
`.Values.govchat.ai.key` (`secret` and `key`: the name of the Secret and of the key).

Tell in the README of the app which data goes to the language model.

## A gateway

A gateway is an app with a chart that gives one address for all language models. The
LiteLLM gateway ([`swf-modulair-gateway-litellm`](https://github.com/GovChat-NL/swf-modulair-gateway-litellm)) is the example. An organisation
can make its own gateway in its own repository and add it with its full address.

```yaml
name: litellm
version: 1.0.0
contract: v2
title: "LiteLLM gateway"
kern: ">=0.2.0 <1.0.0"
chart: chart
port: 4000
gateway:
  path: /v1
  key: LITELLM_MASTER_KEY
  providers: [azure, openai, anthropic, mistral, gemini]
```

| Field | Function |
|---|---|
| `gateway.path` | The path of the API that is compatible with OpenAI. Default: `/v1`. The chat uses `http://<name>:<port><path>`. |
| `gateway.key` | The name of a key in the Secret with the name of the app. The command makes a random value. The chat and the apps with `ai: true` send it as `Authorization: Bearer <key>`. Default: `GATEWAY_KEY`. |
| `gateway.providers` | The values that are permitted for `provider` in `shared/models.yaml`. Default: `[azure]`. |

A gateway gives no tools to the chat (`mcp` is `false`). Only one gateway is possible in
an environment.

The command writes `govchat-values.yaml` in the folder of the gateway and gives it to the
chart as Helm values:

```yaml
govchat:
  local: false                   # true in a local environment
  clients:                       # the labels of the pods that can connect
    - app.kubernetes.io/name: librechat-librechat
    - govchat.app: my-app
  key: { secret: litellm, key: LITELLM_MASTER_KEY }
  models:
    - name: gpt-6.1-terra        # the name that the chat sends as "model"
      default: true
      provider: azure
      deployment: my-terra       # azure only
      baseUrl: https://my-resource.cognitiveservices.azure.com
      apiVersion: "2024-10-21"   # azure only
      key: { secret: librechat-credentials-env, key: AZURE_MODEL_KEY }
      api: responses             # chat or responses
      parameters: { reasoning_effort: none }
    - name: mistral-large-latest
      default: false
      provider: mistral
      key: { secret: litellm, key: MISTRAL_API_KEY }
      api: chat
      parameters: { temperature: 0.2 }
```

Rules for the chart of a gateway. The command does not check these rules. The reviewer of
the gateway must check them.

1. The rules for an app with a chart apply (see below).
2. The gateway answers on `POST <path>/chat/completions` and `GET <path>/models`, as the API of OpenAI does. It supports streaming and tool calls.
3. The gateway accepts each `name` of `govchat.models` as `model`. It adds the `parameters` of that model to the request for the provider. It sends an Azure model to the API in `api`.
4. The gateway refuses a request without the key (`govchat.key`).
5. The NetworkPolicy permits ingress only from the pods in `govchat.clients`. It permits egress only to the providers.
6. The gateway reads each key of a provider from the Secret in `key`. Keys are not in the chart and not in a ConfigMap.
7. If `govchat.local` is `true`, each model has the provider `openai` and a `baseUrl`. That is the replacement model of the local test. The NetworkPolicy must then permit the connection in the namespace.
8. When `govchat.models` changes, the pod starts again with the new models.

## What the command makes for an app with an image

- A Deployment with one container. The container does not run as root, has a read-only file system, and can write only in `/tmp`.
- A Service with the name of the app.
- A NetworkPolicy. Only the LibreChat pod can connect to the app. The app cannot connect to other systems, unless `egress` is `internet`.
- Each part has the label `govchat.app: <name>`.

## Rules for an app with a chart

The command does not check these rules. The reviewer of the app must check them.

1. The Service has the name of the app. An MCP server uses streamable HTTP. Do not use stdio.
2. Each part has the label `govchat.app: <name>`.
3. There is a NetworkPolicy that permits only LibreChat. A connection to the outside is there only if the use case needs it.
4. The image has a fixed version. The container does not run as root. Do not use `latest`.
5. The app runs in the same namespace as the kern and does not touch the data of other apps.
6. Secrets are in the chart by name only.

The command copies the chart into the deploy repository. Thus the reviewer of the pull
request sees the full chart.

## What an app can add to the chat

Only tools (one MCP server) and assistants. The settings of the kern belong to the kern.
An app cannot change them. A gateway adds no tools and no assistants: it replaces the
connection to the models.

If an assistant of an app uses the endpoint and the model of the kern assistant
(`azureOpenAI` and `govchat-standaard`), the command gives it the default model of the
organisation.

## The README of an app

The README contains:

- **The use case:** for whom, what, and why an app is necessary.
- **A test question** that makes the assistant use the tool, with invented test data.
- **The short check:**

  | Question |
  |---|
  | Does the app process personal data? |
  | Does data go to an external service or to a different language model? |
  | Does the app keep data? |
  | Which Secrets are necessary? |
  | What does the language model see of the app? |
  | Who owns the server? |

## Changes without damage

An app tells which version of the contract it obeys (`contract: v2`). New parts are
optional. A new required part is a new main version of the contract.

## Open points

- `title` and `description` are shown to administrators only in `app list` and in the chat. There is no screen.
- Scheduled jobs and storage are not in `app.yaml`. Use a chart.
- "Off after installation" and "on for some assistants only" are not made. `pinned: false` shows the tool in the menu of the user, but this is not tested.
- A token between LibreChat and the app is not made. The NetworkPolicy is the protection.
