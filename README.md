> # ⚠️ NOTE: temporary name
> This repository has the name `swf-modulair-manager` because this is a pilot for a modular
> GovChat. Súdwest-Fryslân started the pilot with the approval of GovChat-NL. If the pilot
> is a success and all parties agree, the name can become `GovChat-NL-manager`.

# swf-modulair-manager: the `govchat` command

The `govchat` command writes the files of a GovChat deploy repository. With one command
you add an app, remove an app, or change a version. The command writes files only. It
does not commit and it does not push.

A change goes to the cluster through a pull request. A second person approves the pull
request. The merge is the deployment: Rancher Fleet reads the repository and deploys it.

This is one of five repositories that belong together:

| Repository | Function |
|---|---|
| [`swf-modulair-kern`](https://github.com/GovChat-NL/swf-modulair-kern) | The basic chat. |
| [`swf-modulair-app-time`](https://github.com/GovChat-NL/swf-modulair-app-time) | The trial app, and the example of an app. |
| [`swf-modulair-gateway-litellm`](https://github.com/GovChat-NL/swf-modulair-gateway-litellm) | The LiteLLM gateway (optional), and the example of a gateway. |
| **`swf-modulair-manager`** | The `govchat` command, and the rules for an app: the contract, [CONTRACT.md](CONTRACT.md) (this repository). |
| [`swf-modulair-deploy-template`](https://github.com/GovChat-NL/swf-modulair-deploy-template) | The start point for the deploy repository of an organisation. |

## Why there is a command

An app is usually an MCP server: a server that gives tools to the assistant. LibreChat
reads one configuration file. An app that adds a tool must be in that file in four places. Helm cannot merge this file. Thus a tool must write it. The `govchat` command
does this, and it does the checks before the change goes to the cluster.

All other files are small and you can read them. You can also write them manually. Then
run `./govchat build` to write the generated files again.

## How to run the command

You need [Node.js](https://nodejs.org) 20 or newer, and `git`. The commands for a cluster
(`secrets`, `verify`, `local`) also need `kubectl`. The command `local` also needs `helm`.

A deploy repository contains the file `govchat`. This file starts the command in a fixed
version. There is no installation step:

```sh
./govchat app list
```

To use a newer version of the command, change the version in the file `govchat` with a
pull request.

## The commands

| Command | Function |
|---|---|
| `./govchat init` | Asks for the values of your organisation and writes the files. |
| `./govchat app list` | Shows the known apps and the installed apps. |
| `./govchat app add <name or address> --env <environment>` | Adds an app, or changes its version. Option: `--version v1.2.3`. |
| `./govchat app remove <name> --env <environment>` | Removes an app. |
| `./govchat app new <name>` | Makes a new app from the example. |
| `./govchat kern set <version> --env <environment>` | Sets the version of the kern. Use `latest` for the newest version. |
| `./govchat build` | Writes the generated files again. |
| `./govchat check` | Fails if the generated files are not current. Use it in the pull request check. |
| `./govchat promote` | Copies the versions from `acceptatie` to `productie`. Options: `--from`, `--to`. |
| `./govchat branding` | Writes `shared/branding.yaml` from the files in `branding/`. |
| `./govchat secrets --env <environment>` | Creates the Secrets in the cluster. An existing Secret keeps its values. The command adds only keys that are missing. |
| `./govchat verify --env <environment>` | Checks that the kern and the apps operate in the cluster. |
| `./govchat local up` | Deploys the local environment to a test cluster on your computer. |
| `./govchat local down` | Deletes the local environment from the test cluster. |

General options: `--repo <folder>` (default: the current folder) and `--context <name>`
(the kubectl context; default: the current context).

## The files in a deploy repository

```
govchat                        starts the command in a fixed version
govchat.yaml                   the environments and the permitted sources
shared/kern.yaml               settings of the kern for all environments
shared/models.yaml             the language models and their parameters (optional)
shared/branding.yaml           the logo and the icons (generated from branding/)
acceptatie/
  kern/
    kern.yaml                  copy from the kern repository: what the kern is
    kern-values.yaml           copy from the kern repository: the settings of the kern
    settings.yaml              settings for this environment (web address, ingress)
    generated.yaml             GENERATED: the LibreChat configuration with the apps
    fleet.yaml                 GENERATED: tells Fleet which chart and which files to use
  apps/
    time/
      app.yaml                 copy from the app repository: what the app is
      settings.yaml            settings of the app for this environment (if the app has settings)
      manifests.yaml           GENERATED: Deployment, Service and NetworkPolicy
      fleet.yaml               GENERATED
    litellm/                   only if you added the gateway
      app.yaml                 copy from the repository of the gateway: what the gateway is
      chart/                   copy from the repository of the gateway: the Helm chart
      govchat-values.yaml      GENERATED: the models for the gateway
      fleet.yaml               GENERATED
productie/
  ... the same
lokaal/
  ... the same, and:
  kern/
    local-services.yaml        copy from the kern repository: the replacement model and a database
```

- A folder in `apps/` means that the app is installed. No folder means no app.
- Each copy contains the address, the version and the commit of its source.
- The command writes the files with `GENERATED` in the first line. Do not edit these files.
- Fleet reads these files directly. There is no other step between the repository and the cluster.

## The models file

The file `shared/models.yaml` contains the language models of the organisation. The file
is optional. Without the file, the chat uses the one model of the kern, as before.

```yaml
models:
  - name: gpt-6.1-terra            # the name of the model at the provider
    label: "GovChat standaard"     # the name that a user sees
    deployment: my-terra           # the name of the deployment in Azure
    default: true
    parameters:
      reasoning_effort: low
  - name: gpt-4.1
    label: "GovChat snel"
    deployment: my-gpt41
    environments: [acceptatie]     # optional: only in these environments
    parameters:
      temperature: 0.2
```

| Field | Required | Function |
|---|---|---|
| `name` | Yes | The name of the model at the provider, not the name of your deployment. LibreChat uses this name to select the correct request for the model. |
| `label` | Yes | The name that a user sees in the chat. Only letters, digits, spaces, dots, hyphens and apostrophes. The first character must be a letter or a digit. |
| `provider` | No | `azure` (default), or a provider that the gateway knows. A provider that is not `azure` needs a gateway. |
| `deployment` | For `azure` | The name of the deployment in Azure. |
| `key` | For other providers | The name of the key in the Secret of the gateway (example: `MISTRAL_API_KEY`). The value is not in the file. |
| `baseUrl` | No | For other providers: the address of the provider, if it is not the standard address. |
| `default` | If there is more than one model | `true` for the model that a new conversation uses. |
| `environments` | No | A list of environments. Without this field, the model is in all environments. |
| `parameters` | No | `reasoning_effort` (`none`, `minimal`, `low`, `medium`, `high`, `xhigh`, `max`), `temperature` (0 to 2), `top_p` (0 to 1), `max_tokens` (a full number larger than 0). |
| `api` | No | `chat` or `responses`. Default: `responses` for the gpt-6 models with `astra`, `sol`, `terra` or `luna` in the name, `chat` for all other models. A local environment always uses `chat`. |

What the command does with the file:

- Each model becomes one assistant in the chat. Each assistant is a copy of the assistant of the kern. Thus the prompt, the description and the tools are the same for each model. The file cannot change them.
- The default model keeps the internal name of the kern assistant. Thus old conversations continue to work.
- All Azure models use the Azure resource, the API version and the key of the kern settings (`shared/kern.yaml`). The command replaces the deployment name at the end of `AZURE_BASE_URL` for each model.
- In a local environment, each model goes to the replacement model, with the chat API.
- An assistant of an app that uses the model of the kern gets the default model.

Why `name` is important: a model such as `gpt-6.1-terra` refuses a request with tools on
the chat API, unless `reasoning_effort` is `none`. LibreChat knows this and uses the
Responses API, but only if it sees the real name of the model.

## The gateway

A gateway is one address for the models of all providers. It is optional. Without a
gateway, the chat connects directly to Azure, and only Azure models are possible. This is
sufficient for a first installation.

A gateway is an app. Before you add it, the deploy repository contains nothing about it.

```sh
./govchat app add litellm --env acceptatie      # add the LiteLLM gateway
./govchat app remove litellm --env acceptatie   # remove it again
```

With a gateway in an environment:

- The organisation fills in the same file, `shared/models.yaml`. A model can now have a `provider` that is not `azure`.
- All models go through the gateway, also the Azure models. The chat connects only to the gateway.
- The command gives the models and their parameters to the chart of the gateway (`<environment>/apps/<gateway>/govchat-values.yaml`). The gateway sends the parameters to the provider.
- The command makes a random key in the Secret of the gateway. The chat gets this key from the Secret.
- The command puts this key in the list `global.librechat.env` of `<environment>/kern/generated.yaml`. If your settings have the same list (for example for the address of the database), the command copies your entries into that file. Helm uses only the last list, so `generated.yaml` is the last values file in an environment with a gateway. Do not add `GOVCHAT_GATEWAY_KEY` to your settings.
- An app with `ai: true` in its `app.yaml` can use the models through the gateway. See [CONTRACT.md](CONTRACT.md).
- In a local environment, the gateway sends each model to the replacement model. No keys of providers are necessary.

The LiteLLM gateway is in its own repository,
[`swf-modulair-gateway-litellm`](https://github.com/GovChat-NL/swf-modulair-gateway-litellm).
It has versions, as each app has: `./govchat app add litellm --version v1.0.0 --env acceptatie`.
It is also the example of a gateway. An organisation can make its own gateway: it is an app
with a chart and a `gateway:` block in `app.yaml`. The rules are in
[CONTRACT.md](CONTRACT.md). Only one gateway is possible in an environment.

A model of a different provider, with the LiteLLM gateway:

```yaml
  - name: mistral-large-latest
    label: "GovChat Mistral"
    provider: mistral
    key: MISTRAL_API_KEY
```

Then give the key: `MISTRAL_API_KEY=... ./govchat secrets --env acceptatie`. If the Secret
is already there, the command adds only the keys that are missing.

## Procedures

### Add an app

1. Add the app:
   ```sh
   ./govchat app add time --env acceptatie
   ```
2. If the command shows settings, write them in `acceptatie/apps/<name>/settings.yaml`. Then run `./govchat build`.
3. If the command shows Secrets, create them: `KEY=... ./govchat secrets --env acceptatie`.
4. Commit on a branch and open a pull request. A second person merges.
5. After Fleet completes the deployment, run `./govchat verify --env acceptatie`.

### Add or change a model

1. Change `shared/models.yaml`. To test a model on `acceptatie` first, give it `environments: [acceptatie]`.
2. Run `./govchat build`. The command shows the models of each environment.
3. Commit on a branch and open a pull request. A second person merges.
4. After the test, remove `environments` from the model. This is a second pull request.

### Move a version to production

1. Run `./govchat promote`.
2. Write the settings for `productie`, if the command shows some.
3. Commit on a branch and open a second pull request. This merge is the release.

### Remove an app

1. Run `./govchat app remove time --env acceptatie`.
2. Commit on a branch and open a pull request.

Fleet deletes all parts of the app. After that, the assistant does not have the tool. A Secret of the app
stays in the cluster. The command shows how to delete it.

### Make a new app

1. Run `./govchat app new my-app`. The command makes a folder with an example server.
2. Obey the instructions in the `README.md` of the new folder.

An app can be one file, `app.yaml`. A more complex app can bring its own Helm chart.
The rules are in [CONTRACT.md](CONTRACT.md).

## The checks

The command stops with an error message in these conditions:

- An address is not in `allowedSources` of `govchat.yaml`.
- A version is not a full version (`v1.2.3`), or the tag is different from the version in the file.
- A folder on the disk is used as a source in an environment that is not local.
- An app obeys a different contract, or does not operate with the kern of the environment.
- An app needs a second app, and that app is missing or has the incorrect version.
- Apps need each other in a circle. Example: A needs B, and B needs A.
- Two apps give an assistant with the same name.
- A required setting is empty, or a setting is not known to the app.
- The title of an app contains a character that is not permitted. LibreChat does not start with such a title.
- An image has no fixed version.
- The settings of the organisation try to replace `librechat.configYamlContent`. This part belongs to the kern.
- `shared/models.yaml` contains a field or a parameter that is not known, or a value that is not permitted.
- A model has no name or no label, or an Azure model has no deployment.
- A model is in the list two times for one environment.
- An environment has no model, no default model, or more than one default model.
- A model has a provider that is not `azure`, and there is no gateway. Or the gateway does not know the provider.
- A model of a different provider has no `key`. An Azure model has a `key` or a `baseUrl`.
- There is a gateway, and there is no `shared/models.yaml`. Or there are two gateways in one environment.
- An app has `ai: true`, and there is no gateway.
- `AZURE_BASE_URL` does not contain `/openai/deployments/<deployment name>`, and there is a models file.

## Rancher Fleet

Make one `GitRepo` for each environment. Each `GitRepo` points to the folder of that
environment:

```yaml
apiVersion: fleet.cattle.io/v1alpha1
kind: GitRepo
metadata:
  name: govchat-acceptatie
  namespace: fleet-local          # the Fleet workspace of the cluster
spec:
  repo: https://gitea.example.nl/<organisation>/govchat-deploy.git
  branch: main
  paths: [acceptatie]
```

Fleet deploys the apps first and then the chat, because the chat connects to the tools
when it starts. When the configuration changes, the chat starts again automatically.

## Tests

Run the automatic tests with `npm test`. They use Git repositories in a temporary folder.
They do not need a network or a cluster.

These tests were done manually on 27 November 2026, on a local cluster (kind, arm64) with
kern 0.2.0 (LibreChat chart 3.2.1, LibreChat v0.8.9), the replacement model and the
MongoDB from the kern:

| Test | Result |
|---|---|
| `local up` with the kern and `time`, then `verify` | OK. LibreChat gets 5 tools from `time`. |
| `app new`, build the image, `app add`, `local up`, `verify` | OK. LibreChat gets the tool of the example server. |
| `app remove time`, `local up`, `verify` | OK. No parts of `time` stay in the cluster. |
| Fleet 0.13.18 with Gitea 1.22: two environments from one repository on one cluster | OK. Fleet deploys the app before the chat. |
| Remove an app in `acceptatie` with a commit | OK. Fleet deletes the app. The chat starts again. `productie` does not change. |
| An app with its own chart and a setting, then `promote` | OK in the two environments. |
| The same repository after an upgrade to Fleet 0.17.0, with a new commit | OK. |

These tests were done manually on 11 December 2026, on a local cluster (kind, arm64) with
kern 0.2.1 and the app `time`. A replacement model recorded each request of LibreChat:

| Test | Result |
|---|---|
| The unchanged deploy template, `check` with this version | OK. The generated files are the same as with version 0.2.0. |
| Kern 0.2.1 without a models file | The request has 5 tools and no `reasoning_effort`. A `reasoning_effort` in `addParams` or in the assistant does not get into the request. |
| Three models in `shared/models.yaml`, `local up`, one question to each assistant | OK. Each request goes to the deployment of its model, with its parameters. |
| The same file for an Azure host name | OK. `gpt-6.1-terra` uses the Responses API with `"reasoning":{"effort":"none"}`. The other models use the chat API with `"reasoning_effort"`. |
| A model that is not gpt-6, with `api: responses` | OK. The request goes to the Responses API. |

Tests of the gateway, 11 December 2026, the same cluster, with LiteLLM 1.113.2:

| Test | Result |
|---|---|
| `app add litellm`, `local up`, `verify` | OK. LibreChat gets the 2 models from the gateway. |
| One question to each assistant | OK. The request goes LibreChat → LiteLLM → replacement model, with the parameters of `shared/models.yaml`. |
| The gateway with the values of an environment that is not local | OK. The Azure model `gpt-6.1-terra` uses the Responses API with `"reasoning":{"effort":"none"}`. The Mistral model goes to the address of Mistral (the answer was 401, because the key was a test value). |
| A model key that is added later, `secrets` | OK. The command adds the key to the Secret. The other values do not change. |
| An app with `ai: true` | OK. The app gets an answer from the gateway. It cannot connect to the replacement model or to a different app. |
| Settings with their own list `global.librechat.env`, `helm template` of the chat chart 3.2.1 with the values files of `fleet.yaml` (version 0.4.1, no cluster) | OK. The chat pod gets the entries of the settings and `GOVCHAT_GATEWAY_KEY`. With version 0.4.0, the key was not in the pod. |

## Not tested and not available

- **The models file with a real Azure resource.** The tests used a replacement model. The answer of Azure to these requests is not tested.
- **A real provider behind the gateway.** No real key was available. The providers `openai`, `anthropic` and `gemini` are not tested.
- **An app with a chart and `ai: true`.** The values file is tested. A real chart is not.
- **The gateway does not keep data.** LiteLLM runs without a database. Thus there are no budgets, no usage reports and no keys for each user.
- **More than one model on the screen.** The requests were sent to the API of LibreChat, not from the browser.
- **A conversation with a tool call.** The replacement model cannot call tools. A test with a real model is necessary.
- **The access checks of `verify` from the outside** (login refused without the account of the organisation). They need a real web address.
- **Rancher.** The tests used Fleet without the Rancher screen.
- **A private Git repository in Fleet.** The test repository was public in the test cluster.
- **The check in a pull request on Gitea.** The workflow file is there. It needs Gitea Actions with a runner.
- **A screen.** There is only the command line. A screen can call the same commands later.
- **"Off after installation".** An installed app is on for all users.
- **Scheduled jobs and storage in `app.yaml`.** An app that needs them must bring a chart.

## Versions

Version 0.4.1 corrects the key of the gateway. If the settings of the organisation had a
list `global.librechat.env`, that list replaced the list of the command, and the chat did
not get the key ("the API key for Gateway is missing"). The command now makes one list
with the entries of the settings and the key. An environment without a gateway gets the
same generated files as with version 0.4.0.

Version 0.4.0 adds the gateway (an app with a `gateway:` block), the LiteLLM gateway, and
`ai: true` for apps.

Version 0.3.0 adds the models file (`shared/models.yaml`). A deploy repository without
this file gets the same generated files as with version 0.2.0.

Version 0.1.0 was the app manager (`manager.js`, with `stacks/`, `deploy/` and
`stack.lock`). Version 0.2.0 replaces it. The two are not compatible.

## Origin

Written on 27 November 2026. The rules to add an MCP server to LibreChat come from
`admin/server.js` of the branch `swf/modulairKern` of `GovChat-NL/GovChat-NL`, commit
`7e2474d`. The licence is not chosen yet. The proposal is EUPL-1.2. The maintainers of
GovChat-NL make the decision.
