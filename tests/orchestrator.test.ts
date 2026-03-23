/**
 * Harness Orchestrator - Tests
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { HarnessOrchestratorPlugin } from '../src/index';
import { AgentConfig, Task, RoutingConfig } from '../src/types';

describe('Orchestrator Plugin', () => {
  let plugin: HarnessOrchestratorPlugin;
  let mockContext: any;

  beforeEach(() => {
    plugin = new HarnessOrchestratorPlugin();
    mockContext = {
      api: {
        registerService: () => {},
        registerHttpRoute: () => {},
        registerCommand: () => {},
        registerHook: () => {}
      }
    };
  });

  describe('Initialization', () => {
    it('should initialize successfully', async () => {
      await expect(plugin.init(mockContext)).resolves.not.toThrow();
    });
  });

  describe('Agent Registration', () => {
    it('should register an agent', async () => {
      await plugin.init(mockContext);
      
      const orchestratorService = (plugin as any).orchestratorService;
      
      const config: AgentConfig = {
        id: 'test-agent',
        name: 'Test Agent',
        description: 'A test agent',
        capabilities: [
          { name: 'text-generation', description: 'Generate text' },
          { name: 'summarization', description: 'Summarize content' }
        ],
        tools: ['search', 'calculator']
      };

      const agent = await orchestratorService.registerAgent(config);
      
      expect(agent.id).toBe('test-agent');
      expect(agent.config.name).toBe('Test Agent');
      expect(agent.status).toBe('idle');
      expect(agent.config.capabilities).toHaveLength(2);
    });

    it('should unregister an agent', async () => {
      await plugin.init(mockContext);
      
      const orchestratorService = (plugin as any).orchestratorService;
      
      await orchestratorService.registerAgent({
        id: 'agent-to-remove',
        name: 'Temp Agent',
        description: 'Temporary',
        capabilities: []
      });

      expect(orchestratorService.getAgent('agent-to-remove')).toBeDefined();

      orchestratorService.unregisterAgent('agent-to-remove');

      expect(orchestratorService.getAgent('agent-to-remove')).toBeUndefined();
    });

    it('should list all agents', async () => {
      await plugin.init(mockContext);
      
      const orchestratorService = (plugin as any).orchestratorService;
      
      await orchestratorService.registerAgent({
        id: 'agent-1',
        name: 'Agent 1',
        description: 'First agent',
        capabilities: [{ name: 'task-a', description: 'Task A' }]
      });

      await orchestratorService.registerAgent({
        id: 'agent-2',
        name: 'Agent 2',
        description: 'Second agent',
        capabilities: [{ name: 'task-b', description: 'Task B' }]
      });

      const agents = orchestratorService.listAgents();
      
      expect(agents).toHaveLength(2);
      expect(agents.map(a => a.id)).toContain('agent-1');
      expect(agents.map(a => a.id)).toContain('agent-2');
    });

    it('should filter agents by status', async () => {
      await plugin.init(mockContext);
      
      const orchestratorService = (plugin as any).orchestratorService;
      
      await orchestratorService.registerAgent({
        id: 'idle-agent',
        name: 'Idle Agent',
        description: 'Idle',
        capabilities: []
      });

      const idleAgents = orchestratorService.listAgents({ status: 'idle' });
      
      expect(idleAgents.every(a => a.status === 'idle')).toBe(true);
    });

    it('should filter agents by capabilities', async () => {
      await plugin.init(mockContext);
      
      const orchestratorService = (plugin as any).orchestratorService;
      
      await orchestratorService.registerAgent({
        id: 'capable-agent',
        name: 'Capable Agent',
        description: 'Has capabilities',
        capabilities: [
          { name: 'coding', description: 'Code generation' },
          { name: 'debugging', description: 'Debug code' }
        ]
      });

      await orchestratorService.registerAgent({
        id: 'simple-agent',
        name: 'Simple Agent',
        description: 'Simple',
        capabilities: [{ name: 'chat', description: 'Chat' }]
      });

      const codingAgents = orchestratorService.listAgents({ 
        capabilities: ['coding'] 
      });
      
      expect(codingAgents).toHaveLength(1);
      expect(codingAgents[0].id).toBe('capable-agent');
    });

    it('should filter agents by tools', async () => {
      await plugin.init(mockContext);
      
      const orchestratorService = (plugin as any).orchestratorService;
      
      await orchestratorService.registerAgent({
        id: 'tool-agent',
        name: 'Tool Agent',
        description: 'Has tools',
        capabilities: [],
        tools: ['search', 'calculator']
      });

      await orchestratorService.registerAgent({
        id: 'no-tool-agent',
        name: 'No Tool Agent',
        description: 'No tools',
        capabilities: [],
        tools: []
      });

      const searchAgents = orchestratorService.listAgents({ 
        hasTools: ['search'] 
      });
      
      expect(searchAgents).toHaveLength(1);
      expect(searchAgents[0].id).toBe('tool-agent');
    });

    it('should update agent configuration', async () => {
      await plugin.init(mockContext);
      
      const orchestratorService = (plugin as any).orchestratorService;
      
      await orchestratorService.registerAgent({
        id: 'update-agent',
        name: 'Original Name',
        description: 'Original description',
        capabilities: []
      });

      orchestratorService.updateAgent('update-agent', {
        name: 'Updated Name',
        description: 'Updated description'
      });

      const agent = orchestratorService.getAgent('update-agent');
      expect(agent?.config.name).toBe('Updated Name');
      expect(agent?.config.description).toBe('Updated description');
    });
  });

  describe('Task Dispatch', () => {
    it('should dispatch task to capable agent', async () => {
      await plugin.init(mockContext);
      
      const orchestratorService = (plugin as any).orchestratorService;
      
      await orchestratorService.registerAgent({
        id: 'task-agent',
        name: 'Task Agent',
        description: 'Handles tasks',
        capabilities: [{ name: 'text-generation', description: 'Generate text' }]
      });

      const task: Task = {
        id: 'task-1',
        type: 'text-generation',
        description: 'Generate a poem',
        input: { topic: 'nature' },
        priority: 'medium'
      };

      const result = await orchestratorService.dispatchTask(task);
      
      expect(result.success).toBe(true);
      expect(result.taskId).toBe('task-1');
    });

    it('should dispatch task to specific agent', async () => {
      await plugin.init(mockContext);
      
      const orchestratorService = (plugin as any).orchestratorService;
      
      await orchestratorService.registerAgent({
        id: 'specific-agent',
        name: 'Specific Agent',
        description: 'Specific',
        capabilities: []
      });

      const task: Task = {
        id: 'task-2',
        type: 'any',
        description: 'Any task',
        input: {},
        priority: 'low'
      };

      const result = await orchestratorService.dispatchToAgent(task, 'specific-agent');
      
      expect(result.success).toBe(true);
    });

    it('should queue task when no agent available', async () => {
      await plugin.init(mockContext);
      
      const orchestratorService = (plugin as any).orchestratorService;
      
      // Don't register any agents

      const task: Task = {
        id: 'queued-task',
        type: 'any',
        description: 'Will be queued',
        input: {},
        priority: 'high'
      };

      const result = await orchestratorService.dispatchTask(task);
      
      expect(result.success).toBe(false);
      expect(result.error?.message).toContain('queued');
    });

    it('should use round-robin routing strategy', async () => {
      await plugin.init(mockContext);
      
      const orchestratorService = (plugin as any).orchestratorService;
      
      await orchestratorService.registerAgent({
        id: 'agent-a',
        name: 'Agent A',
        description: 'Agent A',
        capabilities: [{ name: 'task', description: 'Task' }]
      });

      await orchestratorService.registerAgent({
        id: 'agent-b',
        name: 'Agent B',
        description: 'Agent B',
        capabilities: [{ name: 'task', description: 'Task' }]
      });

      const routing: RoutingConfig = { strategy: 'round-robin' };
      
      const task: Task = {
        id: 'rr-task',
        type: 'task',
        description: 'Round robin task',
        input: {},
        priority: 'medium'
      };

      const result = await orchestratorService.dispatchTask(task, routing);
      
      expect(result.success).toBe(true);
    });

    it('should use load-balancing routing strategy', async () => {
      await plugin.init(mockContext);
      
      const orchestratorService = (plugin as any).orchestratorService;
      
      await orchestratorService.registerAgent({
        id: 'busy-agent',
        name: 'Busy Agent',
        description: 'Busy',
        capabilities: [{ name: 'task', description: 'Task' }]
      });

      // Simulate busy agent
      const agent = orchestratorService.getAgent('busy-agent');
      if (agent) {
        agent.metrics.tasksCompleted = 100;
      }

      await orchestratorService.registerAgent({
        id: 'free-agent',
        name: 'Free Agent',
        description: 'Free',
        capabilities: [{ name: 'task', description: 'Task' }]
      });

      const routing: RoutingConfig = { strategy: 'load-balance' };
      
      const task: Task = {
        id: 'lb-task',
        type: 'task',
        description: 'Load balance task',
        input: {},
        priority: 'medium'
      };

      const result = await orchestratorService.dispatchTask(task, routing);
      
      expect(result.success).toBe(true);
    });

    it('should broadcast task to multiple agents', async () => {
      await plugin.init(mockContext);
      
      const orchestratorService = (plugin as any).orchestratorService;
      
      await orchestratorService.registerAgent({
        id: 'broadcast-agent-1',
        name: 'Broadcast Agent 1',
        description: 'For broadcast',
        capabilities: []
      });

      await orchestratorService.registerAgent({
        id: 'broadcast-agent-2',
        name: 'Broadcast Agent 2',
        description: 'For broadcast',
        capabilities: []
      });

      const task: Task = {
        id: 'broadcast-task',
        type: 'any',
        description: 'Broadcast task',
        input: {},
        priority: 'low'
      };

      const results = await orchestratorService.broadcastTask(task);
      
      expect(results).toHaveLength(2);
      expect(results.every(r => r.success)).toBe(true);
    });
  });

  describe('Task Status', () => {
    it('should track task status', async () => {
      await plugin.init(mockContext);
      
      const orchestratorService = (plugin as any).orchestratorService;
      
      await orchestratorService.registerAgent({
        id: 'status-agent',
        name: 'Status Agent',
        description: 'For status test',
        capabilities: [{ name: 'test', description: 'Test' }]
      });

      const task: Task = {
        id: 'status-task',
        type: 'test',
        description: 'Status test task',
        input: {},
        priority: 'medium'
      };

      const result = await orchestratorService.dispatchTask(task);
      
      const status = orchestratorService.getTaskStatus('status-task');
      
      expect(status.taskId).toBe('status-task');
      expect(status.status).toBe(result.success ? 'completed' : 'failed');
    });

    it('should cancel pending task', async () => {
      await plugin.init(mockContext);
      
      const orchestratorService = (plugin as any).orchestratorService;
      
      // Don't register agents, so task will be queued

      const task: Task = {
        id: 'cancel-task',
        type: 'any',
        description: 'Task to cancel',
        input: {},
        priority: 'low'
      };

      await orchestratorService.dispatchTask(task);
      
      orchestratorService.cancelTask('cancel-task');
      
      const status = orchestratorService.getTaskStatus('cancel-task');
      expect(status.status).toBe('cancelled');
    });
  });

  describe('Agent Handoff', () => {
    it('should perform agent handoff', async () => {
      await plugin.init(mockContext);
      
      const orchestratorService = (plugin as any).orchestratorService;
      
      await orchestratorService.registerAgent({
        id: 'handoff-source',
        name: 'Source Agent',
        description: 'Source',
        capabilities: []
      });

      await orchestratorService.registerAgent({
        id: 'handoff-target',
        name: 'Target Agent',
        description: 'Target',
        capabilities: []
      });

      const handoffContext = {
        sourceAgentId: 'handoff-source',
        targetAgentId: 'handoff-target',
        checkpoint: {
          state: {},
          conversationHistory: [],
          contextVariables: {},
          timestamp: new Date()
        },
        summary: 'Handoff summary',
        pendingTasks: [],
        sharedMemory: {
          entries: [],
          accessControl: { read: [], write: [] }
        }
      };

      await orchestratorService.handoff('handoff-source', 'handoff-target', handoffContext);
      
      const sourceAgent = orchestratorService.getAgent('handoff-source');
      const targetAgent = orchestratorService.getAgent('handoff-target');
      
      expect(sourceAgent?.status).toBe('handed-off');
      expect(targetAgent?.status).toBe('active');
    });

    it('should throw error for non-existent agents in handoff', async () => {
      await plugin.init(mockContext);
      
      const orchestratorService = (plugin as any).orchestratorService;

      await expect(orchestratorService.handoff('non-existent', 'also-non-existent', {} as any))
        .rejects.toThrow('One or both agents not found');
    });
  });

  describe('Broadcast', () => {
    it('should broadcast message to all agents', async () => {
      await plugin.init(mockContext);
      
      const orchestratorService = (plugin as any).orchestratorService;
      
      await orchestratorService.registerAgent({
        id: 'broadcast-receiver-1',
        name: 'Receiver 1',
        description: 'Receiver',
        capabilities: []
      });

      await orchestratorService.registerAgent({
        id: 'broadcast-receiver-2',
        name: 'Receiver 2',
        description: 'Receiver',
        capabilities: []
      });

      const message = {
        id: 'msg-1',
        type: 'notification',
        payload: { message: 'Hello all agents' },
        senderId: 'system',
        timestamp: new Date(),
        priority: 'medium' as const
      };

      await expect(orchestratorService.broadcast(message)).resolves.not.toThrow();
    });

    it('should broadcast to specific agents', async () => {
      await plugin.init(mockContext);
      
      const orchestratorService = (plugin as any).orchestratorService;
      
      await orchestratorService.registerAgent({
        id: 'target-agent',
        name: 'Target',
        description: 'Target',
        capabilities: []
      });

      const message = {
        id: 'msg-2',
        type: 'direct',
        payload: { message: 'Hello target' },
        senderId: 'system',
        targetAgents: ['target-agent'],
        timestamp: new Date(),
        priority: 'high' as const
      };

      await expect(orchestratorService.broadcast(message)).resolves.not.toThrow();
    });
  });

  describe('Coordination Patterns', () => {
    it('should create supervisor coordination', async () => {
      await plugin.init(mockContext);
      
      const orchestratorService = (plugin as any).orchestratorService;

      const coordination = orchestratorService.createCoordination({
        type: 'supervisor',
        config: {
          supervisorAgentId: 'supervisor',
          workerAgentIds: ['worker1', 'worker2'],
          delegationStrategy: 'auto',
          maxIterations: 10
        }
      });

      expect(coordination.id).toBeDefined();
      expect(coordination.pattern.type).toBe('supervisor');

      await coordination.start();
      
      const status = coordination.getStatus();
      expect(status.status).toBe('running');

      await coordination.stop();
    });

    it('should create pipeline coordination', async () => {
      await plugin.init(mockContext);
      
      const orchestratorService = (plugin as any).orchestratorService;

      const coordination = orchestratorService.createCoordination({
        type: 'pipeline',
        config: {
          stages: [
            { id: 'stage1', agentId: 'agent1' },
            { id: 'stage2', agentId: 'agent2' }
          ],
          errorHandling: 'stop'
        }
      });

      expect(coordination.id).toBeDefined();
      expect(coordination.pattern.type).toBe('pipeline');

      await coordination.start();
      
      const status = coordination.getStatus();
      expect(status.status).toBe('running');

      await coordination.stop();
    });
  });

  describe('Metrics', () => {
    it('should return orchestrator metrics', async () => {
      await plugin.init(mockContext);
      
      const orchestratorService = (plugin as any).orchestratorService;
      
      await orchestratorService.registerAgent({
        id: 'metrics-agent',
        name: 'Metrics Agent',
        description: 'For metrics',
        capabilities: [{ name: 'test', description: 'Test' }]
      });

      const task: Task = {
        id: 'metrics-task',
        type: 'test',
        description: 'Metrics task',
        input: {},
        priority: 'medium'
      };

      await orchestratorService.dispatchTask(task);

      const metrics = orchestratorService.getMetrics();
      
      expect(metrics.totalAgents).toBe(1);
      expect(metrics.completedTasks).toBeGreaterThan(0);
    });

    it('should return agent metrics', async () => {
      await plugin.init(mockContext);
      
      const orchestratorService = (plugin as any).orchestratorService;
      
      await orchestratorService.registerAgent({
        id: 'agent-with-metrics',
        name: 'Metrics Agent',
        description: 'For metrics',
        capabilities: [{ name: 'test', description: 'Test' }]
      });

      const task: Task = {
        id: 'agent-metrics-task',
        type: 'test',
        description: 'Agent metrics task',
        input: {},
        priority: 'medium'
      };

      await orchestratorService.dispatchTask(task);

      const metrics = orchestratorService.getAgentMetrics('agent-with-metrics');
      
      expect(metrics.tasksCompleted).toBeGreaterThan(0);
      expect(metrics.lastActive).toBeDefined();
    });

    it('should throw error for non-existent agent metrics', async () => {
      await plugin.init(mockContext);
      
      const orchestratorService = (plugin as any).orchestratorService;

      expect(() => orchestratorService.getAgentMetrics('non-existent'))
        .toThrow('Agent non-existent not found');
    });
  });

  describe('Priority Queue', () => {
    it('should respect task priority', async () => {
      await plugin.init(mockContext);
      
      const orchestratorService = (plugin as any).orchestratorService;
      
      // Don't register agents to queue tasks

      const lowPriorityTask: Task = {
        id: 'low-priority',
        type: 'any',
        description: 'Low priority',
        input: {},
        priority: 'low'
      };

      const highPriorityTask: Task = {
        id: 'high-priority',
        type: 'any',
        description: 'High priority',
        input: {},
        priority: 'high'
      };

      const criticalTask: Task = {
        id: 'critical',
        type: 'any',
        description: 'Critical',
        input: {},
        priority: 'critical'
      };

      await orchestratorService.dispatchTask(lowPriorityTask);
      await orchestratorService.dispatchTask(highPriorityTask);
      await orchestratorService.dispatchTask(criticalTask);

      // All should be queued since no agents
      const metrics = orchestratorService.getMetrics();
      expect(metrics.queueDepth).toBe(3);
    });
  });
});
