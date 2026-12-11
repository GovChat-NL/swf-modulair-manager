'use strict';
// The models file (shared/models.yaml): the language models of one organisation.
// This file reads it, does the checks, and writes the model part of the LibreChat
// configuration. The prompt and all other settings stay as the kern gives them.

const fs = require('node:fs');
const path = require('node:path');
const YAML = require('yaml');

const FILE = 'shared/models.yaml';
const ENDPOINT = 'azureOpenAI';
// The name of the gateway in the LibreChat configuration, and the variable with its key.
const GATEWAY_ENDPOINT = 'gateway';
const GATEWAY_KEY_ENV = 'GOVCHAT_GATEWAY_KEY';

const MODEL_NAME = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,99}$/;
const DEPLOYMENT = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
// LibreChat rejects the full configuration file if a label does not agree with this pattern.
const LABEL = /^[\p{L}\p{N}][\p{L}\p{N}\p{M}'’ .-]*$/u;
// LibreChat sends these models through the Responses API on Azure.
const RESPONSES_MODEL = /^gpt-6(\.\d+)?-(astra|sol|terra|luna)(-|$)/i;

const FIELDS = ['name', 'label', 'default', 'provider', 'deployment', 'key', 'baseUrl', 'api', 'environments', 'parameters'];
const ENV_NAME = /^[A-Z][A-Z0-9_]*$/;
const APIS = ['chat', 'responses'];
const EFFORTS = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'];
const number = (min, max) => (value) => (typeof value === 'number' && value >= min && value <= max) || `must be a number from ${min} to ${max}`;
// The parameters that an organisation can set. Each function returns true or the reason.
const PARAMETERS = {
  reasoning_effort: (value) => EFFORTS.includes(value) || `must be one of: ${EFFORTS.join(', ')}`,
  temperature: number(0, 2),
  top_p: number(0, 1),
  max_tokens: (value) => (Number.isInteger(value) && value > 0) || 'must be a full number larger than 0',
};

const isMap = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const show = (value) => JSON.stringify(value) ?? String(value);

// Reads the models file. Returns null if there is no file: then nothing changes.
// Returns the models of this environment, with the default model marked.
// "gateway" is the gateway app of this environment, if there is one.
function load(root, repo, env, { Fail, gateway }) {
  const file = path.join(root, FILE);
  if (!fs.existsSync(file)) {
    if (gateway) throw new Fail(`${env.name}: the gateway ${gateway.name} needs the file ${FILE}. Make the file, or remove the gateway: ./govchat app remove ${gateway.name} --env ${env.name}`);
    return null;
  }
  const fail = (message) => { throw new Fail(`${FILE}: ${message}`); };
  const need = (ok, message) => { if (!ok) fail(message); };

  let doc;
  try {
    doc = YAML.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    fail(`this is not correct YAML. ${String(error.message).split('\n')[0]}`);
  }
  need(isMap(doc) && Array.isArray(doc.models) && doc.models.length, 'the list "models" is missing or empty. To use the model of the kern, delete this file.');
  const other = Object.keys(doc).filter((key) => key !== 'models');
  need(!other.length, `"${other[0]}" is not known. The file can contain only "models".`);

  const models = doc.models.map((model, index) => {
    let where = `model ${index + 1}`;
    need(isMap(model), `${where} must be a map with "name", "label" and "deployment".`);
    need(typeof model.name === 'string' && MODEL_NAME.test(model.name),
      `${where}: "name" is missing or not valid. Give the name of the model at the provider (example: gpt-6.1-terra). Use letters, digits, dots and hyphens.`);
    where = `the model ${model.name}`;
    for (const key of Object.keys(model)) need(FIELDS.includes(key), `${where}: "${key}" is not known. Known: ${FIELDS.join(', ')}.`);
    need(typeof model.label === 'string' && LABEL.test(model.label),
      `${where}: "label" is missing or not valid. This is the name that a user sees. Use only letters, digits, spaces, dots, hyphens and apostrophes.`);
    need(model.default === undefined || typeof model.default === 'boolean', `${where}: "default" must be true or false.`);
    const provider = model.provider ?? 'azure';
    need(typeof provider === 'string' && /^[a-z0-9][a-z0-9_-]*$/.test(provider), `${where}: "provider" is not valid (example: azure).`);
    if (provider === 'azure') {
      need(typeof model.deployment === 'string' && DEPLOYMENT.test(model.deployment),
        `${where}: "deployment" is missing or not valid. Give the name of the deployment in Azure.`);
      for (const key of ['key', 'baseUrl']) need(model[key] === undefined, `${where}: "${key}" is not possible for the provider "azure". An Azure model uses the connection in shared/kern.yaml.`);
    } else {
      need(model.deployment === undefined, `${where}: "deployment" is only for the provider "azure".`);
      need(typeof model.key === 'string' && ENV_NAME.test(model.key),
        `${where}: "key" is missing or not valid. Give the name of the key in the Secret of the gateway (example: MISTRAL_API_KEY). Do not put the value here.`);
      need(model.baseUrl === undefined || (typeof model.baseUrl === 'string' && /^https?:\/\/[^\s]+$/.test(model.baseUrl)), `${where}: "baseUrl" is not a web address.`);
    }
    need(model.api === undefined || APIS.includes(model.api), `${where}: "api" is ${show(model.api)}. It must be one of: ${APIS.join(', ')}.`);
    const environments = model.environments;
    need(environments === undefined || (Array.isArray(environments) && environments.length), `${where}: "environments" must be a list of environment names.`);
    for (const name of environments ?? []) {
      need(repo.environments[name], `${where}: the environment "${name}" is not in govchat.yaml. Available: ${Object.keys(repo.environments).join(', ')}.`);
    }
    const parameters = model.parameters ?? {};
    need(isMap(parameters), `${where}: "parameters" must be a map.`);
    for (const [key, value] of Object.entries(parameters)) {
      need(PARAMETERS[key], `${where}: the parameter "${key}" is not known. Known: ${Object.keys(PARAMETERS).join(', ')}.`);
      const result = PARAMETERS[key](value);
      need(result === true, `${where}: the parameter "${key}" is ${show(value)}. It ${result}.`);
    }
    return { name: model.name, label: model.label, default: model.default === true, provider, deployment: model.deployment, key: model.key, baseUrl: model.baseUrl, api: model.api, environments, parameters };
  });

  const mine = models.filter((model) => !model.environments || model.environments.includes(env.name));
  need(mine.length, `no model is for the environment ${env.name}. Add "${env.name}" to "environments" of a model, or remove "environments".`);
  const seen = new Set();
  for (const model of mine) {
    need(!seen.has(model.name), `the model ${model.name} is in the list two times for the environment ${env.name}.`);
    seen.add(model.name);
  }
  if (mine.length === 1) mine[0].default = true;
  const defaults = mine.filter((model) => model.default);
  need(defaults.length === 1, defaults.length
    ? `${defaults.length} models have "default: true" for the environment ${env.name}: ${defaults.map((model) => model.name).join(', ')}. Only one is permitted.`
    : `no model has "default: true" for the environment ${env.name}. Add it to one model.`);
  for (const model of mine) {
    if (!gateway) {
      need(model.provider === 'azure', `the model ${model.name} has the provider "${model.provider}" in the environment ${env.name}. Without a gateway, only the provider "azure" is possible. Add a gateway: ./govchat app add litellm --env ${env.name}`);
    } else {
      need(gateway.gateway.providers.includes(model.provider), `the model ${model.name} has the provider "${model.provider}". The gateway ${gateway.name} does not know this provider. Known: ${gateway.gateway.providers.join(', ')}.`);
    }
    // The replacement model of a local environment answers only on the chat API.
    model.api = env.local ? 'chat' : (model.api ?? (RESPONSES_MODEL.test(model.name) ? 'responses' : 'chat'));
  }
  return mine;
}

// The parameters of one model, in the names that LibreChat uses for an Azure group.
function azureParams(model) {
  const { reasoning_effort: effort, temperature, top_p: topP, max_tokens: maxTokens } = model.parameters;
  const add = {
    ...(model.api === 'responses' && { useResponsesApi: true }),
    ...(temperature !== undefined && { temperature }),
    ...(topP !== undefined && { topP }),
    ...(maxTokens !== undefined && { maxTokens }),
    // On the chat API, LibreChat sends "reasoning_effort" only if it is in "modelKwargs".
    ...(effort !== undefined && (model.api === 'responses' ? { reasoning_effort: effort } : { modelKwargs: { reasoning_effort: effort } })),
  };
  return {
    ...(Object.keys(add).length && { addParams: add }),
    ...(model.api === 'chat' && { dropParams: ['useResponsesApi'] }),
  };
}

// Reads the connection to Azure from the first Azure group of the kern configuration.
// A value such as ${AZURE_BASE_URL} is read from the settings of the environment.
function azureConnection(config, { settings, where, Fail }) {
  const fail = (message) => { throw new Fail(message); };
  const groups = config.getIn(['endpoints', ENDPOINT, 'groups'])?.toJSON();
  if (!Array.isArray(groups) || !groups.length) fail(`${where}: "endpoints.${ENDPOINT}.groups" is missing. This kern cannot use ${FILE}.`);
  const { group: _group, models: _models, addParams: _add, dropParams: _drop, baseURL, ...fields } = groups[0];
  const setting = (text) => {
    let name;
    const value = String(text ?? '').replace(/\$\{([A-Z0-9_]+)\}/g, (_, key) => { name = key; return settings?.librechat?.configEnv?.[key] ?? ''; });
    return { name, value };
  };
  // The base URL of the kern ends with one deployment name. Each model has its own deployment.
  let base;
  let origin;
  if (typeof baseURL === 'string') {
    const { name, value } = setting(baseURL);
    const at = value.indexOf('/deployments/');
    if (at < 0) fail(`The setting ${name ?? 'baseURL'} is "${value}". With ${FILE}, it must contain "/openai/deployments/<deployment name>".`);
    base = value.slice(0, at + '/deployments'.length);
    origin = new URL(value).origin;
  }
  return { fields, base, origin, version: setting(fields.version).value, keyName: setting(fields.apiKey).name };
}

// One assistant for each model. Each assistant is a copy of the assistant of the kern.
// Returns the endpoint and the model name that the kern used, and the name of the default model.
function setAssistants(config, models, endpoint, { where, Fail }) {
  const fail = (message) => { throw new Fail(message); };
  const specs = config.getIn(['modelSpecs', 'list'])?.toJSON() ?? [];
  if (!specs.length) fail(`${where}: "modelSpecs.list" is missing. This kern cannot use ${FILE}.`);
  const index = Math.max(0, specs.findIndex((spec) => spec.default === true));
  const example = specs[index];
  const taken = new Set(specs.filter((_, at) => at !== index).map((spec) => spec.name));
  const made = models.map((model) => {
    // The default model keeps the name of the kern assistant. Thus old conversations continue to work.
    const name = model.default ? example.name : model.name;
    if (taken.has(name)) fail(`${FILE}: the name ${name} is already the name of an assistant of the kern.`);
    const { default: _default, ...copy } = example;
    return { ...copy, name, label: model.label, ...(model.default && { default: true }), preset: { ...example.preset, endpoint, model: model.name } };
  });
  specs.splice(index, 1, ...made);
  config.setIn(['modelSpecs', 'list'], config.createNode(specs));
  return { kernEndpoint: example.preset?.endpoint, kernModel: example.preset?.model, endpoint, defaultModel: models.find((model) => model.default).name };
}

// Without a gateway: one Azure group for each model in the configuration of the kern.
function apply(config, models, context) {
  const azure = azureConnection(config, context);
  config.setIn(['endpoints', ENDPOINT, 'groups'], config.createNode(models.map((model) => ({
    group: model.name,
    ...azure.fields,
    ...(azure.base && { baseURL: `${azure.base}/${model.deployment}` }),
    ...azureParams(model),
    models: { [model.name]: { deploymentName: model.deployment } },
  }))));
  return setAssistants(config, models, ENDPOINT, context);
}

// With a gateway: LibreChat connects only to the gateway. The gateway gets the models
// with their parameters. Returns also the values for the chart of the gateway.
function applyGateway(config, models, context) {
  const { gateway, env, kern, clients, Fail } = context;
  const azure = azureConnection(config, context);
  const kernSecret = (kern.secrets ?? []).find((secret) => (secret.provide ?? []).includes(azure.keyName))?.name;
  const kernKey = { secret: kernSecret, key: azure.keyName };
  const needsAzure = env.local || models.some((model) => model.provider === 'azure');
  if (needsAzure && (!azure.origin || !kernSecret)) throw new Fail(`${context.where}: the connection to Azure is not complete. The gateway ${gateway.name} cannot use it.`);

  const { groups: _groups, ...endpointSettings } = config.getIn(['endpoints', ENDPOINT]).toJSON();
  config.deleteIn(['endpoints', ENDPOINT]);
  const custom = config.getIn(['endpoints', 'custom'])?.toJSON() ?? [];
  config.setIn(['endpoints', 'custom'], config.createNode([...custom, {
    name: GATEWAY_ENDPOINT,
    apiKey: `\${${GATEWAY_KEY_ENV}}`,
    baseURL: `http://${gateway.name}:${gateway.port}${gateway.gateway.path}`,
    models: { default: models.map((model) => model.name), fetch: false },
    titleConvo: true,
    ...endpointSettings,
  }]));
  const result = setAssistants(config, models, GATEWAY_ENDPOINT, context);

  const values = {
    govchat: {
      local: Boolean(env.local),
      // The pods that can connect to the gateway.
      clients,
      key: { secret: gateway.name, key: gateway.gateway.key },
      models: models.map((model) => ({
        name: model.name,
        default: model.default,
        // In a local environment, each model goes to the replacement model.
        ...(env.local ? { provider: 'openai', baseUrl: `${azure.origin}/v1`, key: kernKey }
          : model.provider === 'azure' ? { provider: 'azure', deployment: model.deployment, baseUrl: azure.origin, apiVersion: azure.version, key: kernKey }
            : { provider: model.provider, ...(model.baseUrl && { baseUrl: model.baseUrl }), key: { secret: gateway.name, key: model.key } }),
        api: model.api,
        parameters: model.parameters,
      })),
    },
  };
  return { ...result, values };
}

// The keys that the administrator must give for the Secret of the gateway.
const gatewayKeys = (models, env) => (env.local ? [] : [...new Set(models.filter((model) => model.provider !== 'azure').map((model) => model.key))]);

module.exports = { FILE, ENDPOINT, GATEWAY_ENDPOINT, GATEWAY_KEY_ENV, PARAMETERS, load, apply, applyGateway, gatewayKeys };
