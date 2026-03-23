# @openclaw-harness/orchestrator

[![npm version](https://badge.fury.io/js/@openclaw-harness%2Forchestrator.svg)](https://www.npmjs.com/package/@openclaw-harness/orchestrator)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

English | [中文](./README.zh-CN.md)

> Multi-Agent coordination and task dispatching

## Features

- 🤖 **Agent Management** - Register, manage, and monitor multiple Agents
- 🎯 **Smart Routing** - Capability match, load balancing, cost optimization
- 🔄 **Agent Handoff** - Seamless context transfer between agents
- 📢 **Broadcast** - Message broadcasting to multiple agents

## Installation

```bash
npm install @openclaw-harness/orchestrator
```

## Quick Start

```typescript
import { HarnessOrchestratorPlugin } from '@openclaw-harness/orchestrator';

const plugin = new HarnessOrchestratorPlugin();

// Initialize
await plugin.init(openClawContext);

// Get orchestrator service
const orchestratorService = openClawContext.api.getService('harness:orchestrator');

// Register an agent
await orchestratorService.registerAgent({
  id: 'my-agent',
  name: 'My Agent',
  capabilities: [{ name: 'text-generation', description: 'Generate text' }]
});

// Dispatch task
const result = await orchestratorService.dispatchTask({
  id: 'task-1',
  type: 'text-generation',
  description: 'Write a poem',
  input: {},
  priority: 'medium'
});
```

## Documentation

See the [full documentation](https://github.com/SevenTianyu/harness-orchestrator#readme) for more details.

## License

MIT © [OpenClaw Harness Team](https://github.com/SevenTianyu)
