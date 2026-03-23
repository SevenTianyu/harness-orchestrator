/**
 * OpenClaw Harness Orchestrator Plugin
 * 
 * Provides multi-Agent coordination, task dispatching, and handoff management.
 * 
 * @module @openclaw-harness/orchestrator
 */

import { v4 as uuidv4 } from 'uuid';
import {
  AgentConfig,
  AgentHandle,
  AgentStatus,
  AgentMetrics,
  Capability,
  Task,
  TaskResult,
  TaskPriority,
  TaskAssignment,
  RoutingStrategy,
  RoutingConfig,
  RoutingDecision,
  HandoffContext,
  AgentCheckpoint,
  SharedMemory,
  MemoryEntry,
  Message,
  BroadcastMessage,
  CoordinationPattern,
  SupervisorConfig,
  PipelineConfig,
  PipelineStage,
  OrchestratorService,
  Coordination,
  AgentFilter,
  TaskStatus,
  CoordinationStatus,
  OrchestratorMetrics
} from './types';

// Re-export types
export * from './types';

/**
 * Task Queue Implementation
 */
class TaskQueue {
  private queue: Task[] = [];
  private assignments = new Map<string, TaskAssignment>();

  enqueue(task: Task): void {
    // Insert based on priority
    const priorityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
    const insertIndex = this.queue.findIndex(
      t => priorityOrder[t.priority] > priorityOrder[task.priority]
    );
    
    if (insertIndex === -1) {
      this.queue.push(task);
    } else {
      this.queue.splice(insertIndex, 0, task);
    }
  }

  dequeue(): Task | undefined {
    return this.queue.shift();
  }

  peek(): Task | undefined {
    return this.queue[0];
  }

  remove(taskId: string): boolean {
    const index = this.queue.findIndex(t => t.id === taskId);
    if (index !== -1) {
      this.queue.splice(index, 1);
      return true;
    }
    return false;
  }

  assign(taskId: string, agentId: string): void {
    this.assignments.set(taskId, {
      taskId,
      agentId,
      assignedAt: new Date()
    });
  }

  getAssignment(taskId: string): TaskAssignment | undefined {
    return this.assignments.get(taskId);
  }

  get length(): number {
    return this.queue.length;
  }

  get pendingTasks(): Task[] {
    return [...this.queue];
  }
}

/**
 * Routing Engine Implementation
 */
class RoutingEngine {
  selectAgent(
    agents: AgentHandle[], 
    task: Task, 
    config: RoutingConfig
  ): AgentHandle | undefined {
    switch (config.strategy) {
      case 'capability-match':
        return this.capabilityMatch(agents, task);
      case 'round-robin':
        return this.roundRobin(agents);
      case 'load-balance':
        return this.loadBalance(agents);
      case 'cost-optimize':
        return this.costOptimize(agents, task);
      case 'performance-optimize':
        return this.performanceOptimize(agents, task);
      case 'custom':
        return config.customSelector?.(agents, task);
      default:
        return this.capabilityMatch(agents, task);
    }
  }

  private capabilityMatch(agents: AgentHandle[], task: Task): AgentHandle | undefined {
    // Find agents that have the required capabilities
    const capableAgents = agents.filter(agent => {
      if (agent.status !== 'idle') return false;
      
      // Check if agent has the required capability
      const hasCapability = agent.config.capabilities.some(cap => 
        cap.name === task.type || 
        task.type.includes(cap.name)
      );
      
      return hasCapability;
    });

    if (capableAgents.length === 0) return undefined;

    // Select the agent with the best capability match
    return capableAgents.reduce((best, current) => {
      const bestScore = this.calculateCapabilityScore(best, task);
      const currentScore = this.calculateCapabilityScore(current, task);
      return currentScore > bestScore ? current : best;
    });
  }

  private calculateCapabilityScore(agent: AgentHandle, task: Task): number {
    const matchingCapabilities = agent.config.capabilities.filter(cap =>
      cap.name === task.type || task.type.includes(cap.name)
    );
    return matchingCapabilities.length;
  }

  private roundRobin(agents: AgentHandle[]): AgentHandle | undefined {
    const idleAgents = agents.filter(a => a.status === 'idle');
    if (idleAgents.length === 0) return undefined;
    
    // Simple round-robin: select the agent that was active longest ago
    return idleAgents.reduce((oldest, current) =>
      current.metrics.lastActive < oldest.metrics.lastActive ? current : oldest
    );
  }

  private loadBalance(agents: AgentHandle[]): AgentHandle | undefined {
    const idleAgents = agents.filter(a => a.status === 'idle');
    if (idleAgents.length === 0) return undefined;

    // Select agent with lowest task load
    return idleAgents.reduce((lightest, current) =>
      current.metrics.tasksCompleted < lightest.metrics.tasksCompleted ? current : lightest
    );
  }

  private costOptimize(agents: AgentHandle[], task: Task): AgentHandle | undefined {
    // In production, this would consider model costs
    // For now, just return the first idle agent
    return agents.find(a => a.status === 'idle');
  }

  private performanceOptimize(agents: AgentHandle[], task: Task): AgentHandle | undefined {
    const idleAgents = agents.filter(a => a.status === 'idle');
    if (idleAgents.length === 0) return undefined;

    // Select agent with best performance (lowest average response time)
    return idleAgents.reduce((best, current) =>
      current.metrics.averageResponseTime < best.metrics.averageResponseTime ? current : best
    );
  }
}

/**
 * Agent Factory
 */
class AgentFactory {
  private openClawApi: any;

  constructor(openClawApi?: any) {
    this.openClawApi = openClawApi;
  }

  createAgent(config: AgentConfig): AgentHandle {
    const metrics: AgentMetrics = {
      tasksCompleted: 0,
      tasksFailed: 0,
      averageResponseTime: 0,
      lastActive: new Date(),
      totalTokensUsed: 0
    };

    const agent: AgentHandle = {
      id: config.id,
      config,
      status: 'idle',
      metrics,
      execute: async (task: Task): Promise<TaskResult> => {
        const startTime = Date.now();
        
        try {
          agent.status = 'busy';
          agent.metrics.lastActive = new Date();

          // Execute task using OpenClaw API if available
          const result = await this.executeAgentTask(agent, task);
          
          // Update metrics
          agent.metrics.tasksCompleted++;
          const duration = Date.now() - startTime;
          agent.metrics.averageResponseTime = 
            (agent.metrics.averageResponseTime * (agent.metrics.tasksCompleted - 1) + duration) /
            agent.metrics.tasksCompleted;

          agent.status = 'idle';
          
          return result;

        } catch (error) {
          agent.metrics.tasksFailed++;
          agent.status = 'error';
          
          return {
            taskId: task.id,
            success: false,
            error: error as Error,
            duration: Date.now() - startTime
          };
        }
      },
      receiveHandoff: async (context: HandoffContext): Promise<void> => {
        // Handle handoff from another agent
        console.log(`Agent ${agent.id} received handoff from ${context.sourceAgentId}`);
        agent.status = 'active';
      },
      receiveBroadcast: async (message: BroadcastMessage): Promise<void> => {
        // Handle broadcast message
        console.log(`Agent ${agent.id} received broadcast: ${message.type}`);
      }
    };

    return agent;
  }

  private async executeAgentTask(agent: AgentHandle, task: Task): Promise<TaskResult> {
    // If OpenClaw API is available, use it to execute the agent
    if (this.openClawApi) {
      try {
        // Try to execute via OpenClaw's agent execution API
        let result: any;

        if (this.openClawApi.executeAgent) {
          result = await this.openClawApi.executeAgent(agent.id, {
            prompt: task.description,
            context: task.context,
            tools: agent.config.tools
          });
        } else if (this.openClawApi.generate) {
          // Fallback to direct generation
          result = await this.openClawApi.generate({
            prompt: task.description,
            tools: agent.config.tools,
            model: agent.config.model
          });
        } else {
          // Simulate execution if no API available
          await this.simulateExecution();
          return {
            taskId: task.id,
            success: true,
            output: {
              agentId: agent.id,
              taskType: task.type,
              result: `Processed by ${agent.config.name}`,
              timestamp: new Date().toISOString()
            },
            duration: 100,
            tokensUsed: 150
          };
        }

        return {
          taskId: task.id,
          success: true,
          output: result.response || result.content || result,
          duration: result.duration || 100,
          tokensUsed: result.tokensUsed || result.usage?.totalTokens
        };
      } catch (error) {
        console.error(`Agent ${agent.id} execution failed:`, error);
        throw error;
      }
    }

    // Simulate execution if no OpenClaw API
    await this.simulateExecution();

    return {
      taskId: task.id,
      success: true,
      output: {
        agentId: agent.id,
        taskType: task.type,
        result: `Processed by ${agent.config.name}`,
        timestamp: new Date().toISOString()
      },
      duration: 100,
      tokensUsed: 150
    };
  }

  private async simulateExecution(): Promise<void> {
    // Simulate processing time
    await new Promise(resolve => setTimeout(resolve, 100));
  }
}

/**
 * Coordination Implementations
 */
class SupervisorCoordination implements Coordination {
  id: string;
  pattern: CoordinationPattern;
  private config: SupervisorConfig;
  private status: CoordinationStatus = {
    status: 'stopped',
    activeAgents: [],
    pendingTasks: 0,
    completedTasks: 0
  };

  constructor(id: string, config: SupervisorConfig) {
    this.id = id;
    this.pattern = { type: 'supervisor', config: {} };
    this.config = config;
  }

  async start(): Promise<void> {
    this.status.status = 'running';
    this.status.activeAgents = [this.config.supervisorAgentId, ...this.config.workerAgentIds];
    console.log(`Supervisor coordination ${this.id} started`);
  }

  async stop(): Promise<void> {
    this.status.status = 'stopped';
    this.status.activeAgents = [];
    console.log(`Supervisor coordination ${this.id} stopped`);
  }

  getStatus(): CoordinationStatus {
    return { ...this.status };
  }
}

class PipelineCoordination implements Coordination {
  id: string;
  pattern: CoordinationPattern;
  private config: PipelineConfig;
  private status: CoordinationStatus = {
    status: 'stopped',
    activeAgents: [],
    pendingTasks: 0,
    completedTasks: 0
  };

  constructor(id: string, config: PipelineConfig) {
    this.id = id;
    this.pattern = { type: 'pipeline', config: {} };
    this.config = config;
  }

  async start(): Promise<void> {
    this.status.status = 'running';
    this.status.activeAgents = this.config.stages.map(s => s.agentId);
    console.log(`Pipeline coordination ${this.id} started with ${this.config.stages.length} stages`);
  }

  async stop(): Promise<void> {
    this.status.status = 'stopped';
    this.status.activeAgents = [];
    console.log(`Pipeline coordination ${this.id} stopped`);
  }

  getStatus(): CoordinationStatus {
    return { ...this.status };
  }
}

/**
 * Orchestrator Service Implementation
 */
class OrchestratorServiceImpl implements OrchestratorService {
  private agents = new Map<string, AgentHandle>();
  private taskQueue = new TaskQueue();
  private routingEngine = new RoutingEngine();
  private agentFactory: AgentFactory;
  private coordinations = new Map<string, Coordination>();
  private taskStatuses = new Map<string, TaskStatus>();
  private openClawApi: any;

  constructor(openClawApi?: any) {
    this.openClawApi = openClawApi;
    this.agentFactory = new AgentFactory(openClawApi);
  }

  setOpenClawApi(api: any): void {
    this.openClawApi = api;
    this.agentFactory = new AgentFactory(api);
  }

  // Agent Management
  async registerAgent(config: AgentConfig): Promise<AgentHandle> {
    const agent = this.agentFactory.createAgent(config);
    this.agents.set(agent.id, agent);
    console.log(`Agent registered: ${agent.id} (${agent.config.name})`);
    return agent;
  }

  unregisterAgent(agentId: string): void {
    const agent = this.agents.get(agentId);
    if (agent) {
      this.agents.delete(agentId);
      console.log(`Agent unregistered: ${agentId}`);
    }
  }

  getAgent(agentId: string): AgentHandle | undefined {
    return this.agents.get(agentId);
  }

  listAgents(filter?: AgentFilter): AgentHandle[] {
    let agents = Array.from(this.agents.values());

    if (filter?.status) {
      agents = agents.filter(a => a.status === filter.status);
    }

    if (filter?.capabilities) {
      agents = agents.filter(a =>
        filter.capabilities!.some(cap =>
          a.config.capabilities.some(c => c.name === cap)
        )
      );
    }

    if (filter?.hasTools) {
      agents = agents.filter(a =>
        filter.hasTools!.every(tool => a.config.tools?.includes(tool))
      );
    }

    return agents;
  }

  updateAgent(agentId: string, updates: Partial<AgentConfig>): void {
    const agent = this.agents.get(agentId);
    if (agent) {
      agent.config = { ...agent.config, ...updates };
    }
  }

  // Task Management
  async dispatchTask(task: Task, routing?: RoutingConfig): Promise<TaskResult> {
    const config: RoutingConfig = routing || { strategy: 'capability-match' };
    
    // Select agent
    const agent = this.routingEngine.selectAgent(
      Array.from(this.agents.values()),
      task,
      config
    );

    if (!agent) {
      // No agent available, queue the task
      this.taskQueue.enqueue(task);
      this.taskStatuses.set(task.id, {
        taskId: task.id,
        status: 'pending',
        progress: 0
      });

      return {
        taskId: task.id,
        success: false,
        error: new Error('No agent available, task queued'),
        duration: 0
      };
    }

    return this.executeTask(task, agent);
  }

  async dispatchToAgent(task: Task, agentId: string): Promise<TaskResult> {
    const agent = this.agents.get(agentId);
    if (!agent) {
      return {
        taskId: task.id,
        success: false,
        error: new Error(`Agent ${agentId} not found`),
        duration: 0
      };
    }

    return this.executeTask(task, agent);
  }

  async broadcastTask(task: Task, targetAgents?: string[]): Promise<TaskResult[]> {
    const agents = targetAgents 
      ? targetAgents.map(id => this.agents.get(id)).filter(Boolean) as AgentHandle[]
      : Array.from(this.agents.values());

    return Promise.all(agents.map(agent => this.executeTask(task, agent)));
  }

  private async executeTask(task: Task, agent: AgentHandle): Promise<TaskResult> {
    // Update task status
    this.taskStatuses.set(task.id, {
      taskId: task.id,
      status: 'in-progress',
      assignedAgent: agent.id,
      progress: 0,
      startTime: new Date()
    });

    this.taskQueue.assign(task.id, agent.id);

    // Execute task
    const result = await agent.execute(task);

    // Update task status
    this.taskStatuses.set(task.id, {
      taskId: task.id,
      status: result.success ? 'completed' : 'failed',
      assignedAgent: agent.id,
      progress: 100,
      startTime: this.taskStatuses.get(task.id)?.startTime,
      endTime: new Date()
    });

    return result;
  }

  getTaskStatus(taskId: string): TaskStatus {
    const status = this.taskStatuses.get(taskId);
    if (!status) {
      return {
        taskId,
        status: 'pending',
        progress: 0
      };
    }
    return status;
  }

  cancelTask(taskId: string): void {
    const status = this.taskStatuses.get(taskId);
    if (status && status.status === 'pending') {
      this.taskQueue.remove(taskId);
      this.taskStatuses.set(taskId, {
        ...status,
        status: 'cancelled'
      });
    }
  }

  // Coordination
  async handoff(fromAgentId: string, toAgentId: string, context: HandoffContext): Promise<void> {
    const fromAgent = this.agents.get(fromAgentId);
    const toAgent = this.agents.get(toAgentId);

    if (!fromAgent || !toAgent) {
      throw new Error('One or both agents not found');
    }

    // Create checkpoint
    const checkpoint: AgentCheckpoint = {
      state: { handedOff: true },
      conversationHistory: [],
      contextVariables: {},
      timestamp: new Date()
    };

    const handoffContext: HandoffContext = {
      ...context,
      sourceAgentId: fromAgentId,
      targetAgentId: toAgentId,
      checkpoint
    };

    // Notify target agent
    if (toAgent.receiveHandoff) {
      await toAgent.receiveHandoff(handoffContext);
    }

    // Update agent statuses
    fromAgent.status = 'handed-off';
    toAgent.status = 'active';

    console.log(`Handoff completed: ${fromAgentId} -> ${toAgentId}`);
  }

  async broadcast(message: BroadcastMessage): Promise<void> {
    const agents = message.targetAgents 
      ? message.targetAgents.map(id => this.agents.get(id)).filter(Boolean) as AgentHandle[]
      : Array.from(this.agents.values());

    await Promise.all(
      agents.map(async agent => {
        if (agent.receiveBroadcast) {
          await agent.receiveBroadcast(message);
        }
      })
    );
  }

  createCoordination(pattern: CoordinationPattern): Coordination {
    const id = uuidv4();
    let coordination: Coordination;

    switch (pattern.type) {
      case 'supervisor':
        coordination = new SupervisorCoordination(id, pattern.config as SupervisorConfig);
        break;
      case 'pipeline':
        coordination = new PipelineCoordination(id, pattern.config as PipelineConfig);
        break;
      default:
        throw new Error(`Unknown coordination pattern: ${pattern.type}`);
    }

    this.coordinations.set(id, coordination);
    return coordination;
  }

  // Monitoring
  getMetrics(): OrchestratorMetrics {
    const agents = Array.from(this.agents.values());
    const completedTasks = agents.reduce((sum, a) => sum + a.metrics.tasksCompleted, 0);
    const failedTasks = agents.reduce((sum, a) => sum + a.metrics.tasksFailed, 0);
    const totalDuration = agents.reduce((sum, a) => sum + a.metrics.averageResponseTime * a.metrics.tasksCompleted, 0);

    return {
      totalAgents: agents.length,
      activeAgents: agents.filter(a => a.status === 'busy').length,
      totalTasks: completedTasks + failedTasks,
      completedTasks,
      failedTasks,
      averageTaskDuration: completedTasks > 0 ? totalDuration / completedTasks : 0,
      queueDepth: this.taskQueue.length
    };
  }

  getAgentMetrics(agentId: string): AgentMetrics {
    const agent = this.agents.get(agentId);
    if (!agent) {
      throw new Error(`Agent ${agentId} not found`);
    }
    return { ...agent.metrics };
  }
}

/**
 * Harness Orchestrator Plugin
 * 
 * Main plugin class that integrates with OpenClaw
 */
export class HarnessOrchestratorPlugin {
  name = 'openclaw-harness-orchestrator';
  version = '0.1.0';
  
  private orchestratorService: OrchestratorServiceImpl;
  private api: any;

  constructor() {
    this.orchestratorService = new OrchestratorServiceImpl();
  }

  /**
   * Initialize plugin with context (alias for register)
   */
  async init(context: any): Promise<void> {
    return this.register(context.api || context);
  }

  /**
   * OpenClaw plugin entrypoint registration.
   *
   * Registers in-process services, HTTP routes, CLI commands, and tools.
   */
  async register(api: any): Promise<void> {
    this.api = api;
    
    // Set OpenClaw API for agent execution
    this.orchestratorService.setOpenClawApi(api);

    const orchestratorService = Object.assign(this.orchestratorService, {
      id: 'harness:orchestrator',
      start: async (_ctx: any) => {
        // no-op: in-memory orchestrator registry
      },
    });
    api.registerService(orchestratorService);

    // Register HTTP routes
    this.registerHttpRoutes(api);

    // Register CLI commands
    this.registerCliCommands(api);

    // Register tools
    this.registerTools(api);
  }

  /**
   * Register HTTP routes for orchestrator management
   */
  private registerHttpRoutes(api: any): void {
    // List agents
    api.registerHttpRoute?.({
      method: 'GET',
      path: '/harness/agents',
      handler: async (req: any, res: any) => {
        try {
          const filter: AgentFilter = {
            status: req.query.status,
            capabilities: req.query.capabilities?.split(','),
            hasTools: req.query.hasTools?.split(',')
          };

          const agents = this.orchestratorService.listAgents(filter);
          
          res.json({
            success: true,
            count: agents.length,
            agents: agents.map(a => ({
              id: a.id,
              name: a.config.name,
              status: a.status,
              capabilities: a.config.capabilities.map(c => c.name),
              tools: a.config.tools,
              metrics: a.metrics
            }))
          });
        } catch (error) {
          res.status(500).json({ 
            success: false, 
            error: (error as Error).message 
          });
        }
      }
    });

    // Get agent by ID
    api.registerHttpRoute?.({
      method: 'GET',
      path: '/harness/agents/:id',
      handler: async (req: any, res: any) => {
        try {
          const { id } = req.params;
          const agent = this.orchestratorService.getAgent(id);
          
          if (!agent) {
            res.status(404).json({ 
              success: false, 
              error: `Agent ${id} not found` 
            });
            return;
          }

          res.json({
            success: true,
            agent: {
              id: agent.id,
              name: agent.config.name,
              description: agent.config.description,
              status: agent.status,
              capabilities: agent.config.capabilities,
              tools: agent.config.tools,
              model: agent.config.model,
              metrics: agent.metrics
            }
          });
        } catch (error) {
          res.status(500).json({ 
            success: false, 
            error: (error as Error).message 
          });
        }
      }
    });

    // Register agent
    api.registerHttpRoute?.({
      method: 'POST',
      path: '/harness/agents',
      handler: async (req: any, res: any) => {
        try {
          const config: AgentConfig = req.body;
          const agent = await this.orchestratorService.registerAgent(config);
          res.status(201).json({ 
            success: true,
            agent: { 
              id: agent.id, 
              name: agent.config.name, 
              status: agent.status 
            } 
          });
        } catch (error) {
          res.status(500).json({ 
            success: false, 
            error: (error as Error).message 
          });
        }
      }
    });

    // Unregister agent
    api.registerHttpRoute?.({
      method: 'DELETE',
      path: '/harness/agents/:id',
      handler: async (req: any, res: any) => {
        try {
          const { id } = req.params;
          this.orchestratorService.unregisterAgent(id);
          res.json({ 
            success: true, 
            message: `Agent ${id} unregistered` 
          });
        } catch (error) {
          res.status(500).json({ 
            success: false, 
            error: (error as Error).message 
          });
        }
      }
    });

    // Update agent
    api.registerHttpRoute?.({
      method: 'PATCH',
      path: '/harness/agents/:id',
      handler: async (req: any, res: any) => {
        try {
          const { id } = req.params;
          const updates = req.body;
          this.orchestratorService.updateAgent(id, updates);
          const agent = this.orchestratorService.getAgent(id);
          res.json({ 
            success: true, 
            agent: {
              id: agent?.id,
              name: agent?.config.name,
              status: agent?.status
            }
          });
        } catch (error) {
          res.status(500).json({ 
            success: false, 
            error: (error as Error).message 
          });
        }
      }
    });

    // Dispatch task
    api.registerHttpRoute?.({
      method: 'POST',
      path: '/harness/tasks',
      handler: async (req: any, res: any) => {
        try {
          const task: Task = req.body;
          const routing: RoutingConfig | undefined = req.body.routing;
          
          const result = await this.orchestratorService.dispatchTask(task, routing);
          res.json({ ...result });
        } catch (error) {
          res.status(500).json({ 
            success: false, 
            error: (error as Error).message 
          });
        }
      }
    });

    // Dispatch to specific agent
    api.registerHttpRoute?.({
      method: 'POST',
      path: '/harness/agents/:id/tasks',
      handler: async (req: any, res: any) => {
        try {
          const { id } = req.params;
          const task: Task = req.body;
          
          const result = await this.orchestratorService.dispatchToAgent(task, id);
          res.json({ ...result });
        } catch (error) {
          res.status(500).json({ 
            success: false, 
            error: (error as Error).message 
          });
        }
      }
    });

    // Get task status
    api.registerHttpRoute?.({
      method: 'GET',
      path: '/harness/tasks/:id',
      handler: async (req: any, res: any) => {
        try {
          const { id } = req.params;
          const status = this.orchestratorService.getTaskStatus(id);
          res.json({ success: true, ...status });
        } catch (error) {
          res.status(500).json({ 
            success: false, 
            error: (error as Error).message 
          });
        }
      }
    });

    // Cancel task
    api.registerHttpRoute?.({
      method: 'POST',
      path: '/harness/tasks/:id/cancel',
      handler: async (req: any, res: any) => {
        try {
          const { id } = req.params;
          this.orchestratorService.cancelTask(id);
          res.json({ 
            success: true, 
            message: `Task ${id} cancelled` 
          });
        } catch (error) {
          res.status(500).json({ 
            success: false, 
            error: (error as Error).message 
          });
        }
      }
    });

    // Handoff
    api.registerHttpRoute?.({
      method: 'POST',
      path: '/harness/handoff',
      handler: async (req: any, res: any) => {
        try {
          const { fromAgentId, toAgentId, context } = req.body;
          await this.orchestratorService.handoff(fromAgentId, toAgentId, context);
          res.json({ 
            success: true, 
            message: `Handoff completed: ${fromAgentId} -> ${toAgentId}` 
          });
        } catch (error) {
          res.status(500).json({ 
            success: false, 
            error: (error as Error).message 
          });
        }
      }
    });

    // Broadcast
    api.registerHttpRoute?.({
      method: 'POST',
      path: '/harness/broadcast',
      handler: async (req: any, res: any) => {
        try {
          const message: BroadcastMessage = req.body;
          await this.orchestratorService.broadcast(message);
          res.json({ 
            success: true, 
            message: 'Broadcast sent' 
          });
        } catch (error) {
          res.status(500).json({ 
            success: false, 
            error: (error as Error).message 
          });
        }
      }
    });

    // Get metrics
    api.registerHttpRoute?.({
      method: 'GET',
      path: '/harness/orchestrator/metrics',
      handler: async (req: any, res: any) => {
        try {
          const metrics = this.orchestratorService.getMetrics();
          res.json({ success: true, metrics });
        } catch (error) {
          res.status(500).json({ 
            success: false, 
            error: (error as Error).message 
          });
        }
      }
    });

    // Get agent metrics
    api.registerHttpRoute?.({
      method: 'GET',
      path: '/harness/agents/:id/metrics',
      handler: async (req: any, res: any) => {
        try {
          const { id } = req.params;
          const metrics = this.orchestratorService.getAgentMetrics(id);
          res.json({ success: true, agentId: id, metrics });
        } catch (error) {
          res.status(404).json({ 
            success: false, 
            error: (error as Error).message 
          });
        }
      }
    });

    // Create coordination
    api.registerHttpRoute?.({
      method: 'POST',
      path: '/harness/coordinations',
      handler: async (req: any, res: any) => {
        try {
          const pattern: CoordinationPattern = req.body;
          const coordination = this.orchestratorService.createCoordination(pattern);
          res.status(201).json({
            success: true,
            coordination: {
              id: coordination.id,
              type: coordination.pattern.type
            }
          });
        } catch (error) {
          res.status(500).json({ 
            success: false, 
            error: (error as Error).message 
          });
        }
      }
    });
  }

  /**
   * Register CLI commands
   */
  private registerCliCommands(api: any): void {
    // List agents
    api.registerCommand?.({
      name: 'harness:agent:list',
      description: 'List all registered agents',
      handler: async () => {
        const agents = this.orchestratorService.listAgents();
        
        if (agents.length === 0) {
          console.log('No agents registered.');
          return;
        }

        console.log('Registered Agents:');
        console.log('==================');
        console.table(agents.map(a => ({
          ID: a.id,
          Name: a.config.name,
          Status: a.status,
          Capabilities: a.config.capabilities.map(c => c.name).join(', '),
          'Tasks Completed': a.metrics.tasksCompleted
        })));
      }
    });

    // Register agent
    api.registerCommand?.({
      name: 'harness:agent:register',
      description: 'Register a new agent from JSON file',
      arguments: [
        { name: 'file', required: true, description: 'Path to agent config JSON file' }
      ],
      handler: async (args: any) => {
        try {
          const fs = require('fs');
          const config: AgentConfig = JSON.parse(fs.readFileSync(args.file, 'utf8'));
          const agent = await this.orchestratorService.registerAgent(config);
          console.log(`✅ Agent registered: ${agent.id} (${agent.config.name})`);
        } catch (error) {
          console.error('❌ Error:', (error as Error).message);
        }
      }
    });

    // Unregister agent
    api.registerCommand?.({
      name: 'harness:agent:unregister',
      description: 'Unregister an agent',
      arguments: [
        { name: 'agentId', required: true, description: 'Agent ID to unregister' }
      ],
      handler: async (args: any) => {
        try {
          this.orchestratorService.unregisterAgent(args.agentId);
          console.log(`✅ Agent ${args.agentId} unregistered`);
        } catch (error) {
          console.error('❌ Error:', (error as Error).message);
        }
      }
    });

    // Get agent status
    api.registerCommand?.({
      name: 'harness:agent:status',
      description: 'Get detailed agent status',
      arguments: [
        { name: 'agentId', required: true, description: 'Agent ID' }
      ],
      handler: async (args: any) => {
        try {
          const agent = this.orchestratorService.getAgent(args.agentId);
          if (!agent) {
            console.log(`❌ Agent ${args.agentId} not found`);
            return;
          }

          console.log('Agent Details:');
          console.log('==============');
          console.log(`ID: ${agent.id}`);
          console.log(`Name: ${agent.config.name}`);
          console.log(`Status: ${agent.status}`);
          console.log(`Description: ${agent.config.description || 'N/A'}`);
          console.log(`Capabilities: ${agent.config.capabilities.map(c => c.name).join(', ')}`);
          console.log(`Tools: ${agent.config.tools?.join(', ') || 'None'}`);
          console.log('\nMetrics:');
          console.log(`  Tasks Completed: ${agent.metrics.tasksCompleted}`);
          console.log(`  Tasks Failed: ${agent.metrics.tasksFailed}`);
          console.log(`  Avg Response Time: ${agent.metrics.averageResponseTime.toFixed(2)}ms`);
          console.log(`  Total Tokens: ${agent.metrics.totalTokensUsed}`);
        } catch (error) {
          console.error('❌ Error:', (error as Error).message);
        }
      }
    });

    // Dispatch task
    api.registerCommand?.({
      name: 'harness:task:dispatch',
      description: 'Dispatch a task to an agent',
      arguments: [
        { name: 'task', required: true, description: 'Task JSON string' }
      ],
      handler: async (args: any) => {
        try {
          const task: Task = JSON.parse(args.task);
          console.log(`🚀 Dispatching task: ${task.id}`);
          
          const result = await this.orchestratorService.dispatchTask(task);

          if (result.success) {
            console.log('✅ Task completed successfully');
            console.log('Output:', JSON.stringify(result.output, null, 2));
          } else {
            console.log('❌ Task failed');
            console.log('Error:', result.error?.message);
          }
          
          console.log(`Duration: ${result.duration}ms`);
        } catch (error) {
          console.error('❌ Error:', (error as Error).message);
        }
      }
    });

    // Dispatch to specific agent
    api.registerCommand?.({
      name: 'harness:task:dispatch-to',
      description: 'Dispatch a task to a specific agent',
      arguments: [
        { name: 'agentId', required: true, description: 'Target agent ID' },
        { name: 'task', required: true, description: 'Task JSON string' }
      ],
      handler: async (args: any) => {
        try {
          const task: Task = JSON.parse(args.task);
          console.log(`🚀 Dispatching task to agent ${args.agentId}`);
          
          const result = await this.orchestratorService.dispatchToAgent(task, args.agentId);

          if (result.success) {
            console.log('✅ Task completed successfully');
            console.log('Output:', JSON.stringify(result.output, null, 2));
          } else {
            console.log('❌ Task failed');
            console.log('Error:', result.error?.message);
          }
          
          console.log(`Duration: ${result.duration}ms`);
        } catch (error) {
          console.error('❌ Error:', (error as Error).message);
        }
      }
    });

    // Get task status
    api.registerCommand?.({
      name: 'harness:task:status',
      description: 'Get task status',
      arguments: [
        { name: 'taskId', required: true, description: 'Task ID' }
      ],
      handler: async (args: any) => {
        try {
          const status = this.orchestratorService.getTaskStatus(args.taskId);
          console.log('Task Status:');
          console.log('============');
          console.log(`Task ID: ${status.taskId}`);
          console.log(`Status: ${status.status}`);
          console.log(`Progress: ${status.progress}%`);
          console.log(`Assigned Agent: ${status.assignedAgent || 'N/A'}`);
          if (status.startTime) console.log(`Start Time: ${status.startTime.toISOString()}`);
          if (status.endTime) console.log(`End Time: ${status.endTime.toISOString()}`);
        } catch (error) {
          console.error('❌ Error:', (error as Error).message);
        }
      }
    });

    // Handoff
    api.registerCommand?.({
      name: 'harness:agent:handoff',
      description: 'Perform agent handoff',
      arguments: [
        { name: 'fromAgentId', required: true, description: 'Source agent ID' },
        { name: 'toAgentId', required: true, description: 'Target agent ID' }
      ],
      handler: async (args: any) => {
        try {
          await this.orchestratorService.handoff(
            args.fromAgentId, 
            args.toAgentId,
            {
              sourceAgentId: args.fromAgentId,
              targetAgentId: args.toAgentId,
              checkpoint: {
                state: {},
                conversationHistory: [],
                contextVariables: {},
                timestamp: new Date()
              },
              summary: 'Manual handoff via CLI',
              pendingTasks: [],
              sharedMemory: { entries: [], accessControl: { read: [], write: [] } },
              reason: 'manual-handoff'
            }
          );
          console.log(`✅ Handoff completed: ${args.fromAgentId} -> ${args.toAgentId}`);
        } catch (error) {
          console.error('❌ Error:', (error as Error).message);
        }
      }
    });

    // Show metrics
    api.registerCommand?.({
      name: 'harness:orchestrator:metrics',
      description: 'Show orchestrator metrics',
      handler: async () => {
        const metrics = this.orchestratorService.getMetrics();
        
        console.log('Orchestrator Metrics:');
        console.log('=====================');
        console.log(`Total Agents: ${metrics.totalAgents}`);
        console.log(`Active Agents: ${metrics.activeAgents}`);
        console.log(`Total Tasks: ${metrics.totalTasks}`);
        console.log(`Completed Tasks: ${metrics.completedTasks}`);
        console.log(`Failed Tasks: ${metrics.failedTasks}`);
        console.log(`Average Task Duration: ${metrics.averageTaskDuration.toFixed(2)}ms`);
        console.log(`Queue Depth: ${metrics.queueDepth}`);
      }
    });
  }

  /**
   * Register tools for OpenClaw integration
   */
  private registerTools(api: any): void {
    // Register agent tool
    api.registerTool?.({
      name: 'harness:register_agent',
      description: 'Register a new agent with the orchestrator',
      parameters: {
        config: { 
          type: 'object', 
          description: 'Agent configuration object' 
        }
      },
      handler: async (params: any) => {
        const agent = await this.orchestratorService.registerAgent(params.config);
        return {
          success: true,
          agentId: agent.id,
          name: agent.config.name,
          status: agent.status
        };
      }
    });

    // Dispatch task tool
    api.registerTool?.({
      name: 'harness:dispatch_task',
      description: 'Dispatch a task to an available agent',
      parameters: {
        task: { 
          type: 'object', 
          description: 'Task object with id, type, description' 
        },
        routing: { 
          type: 'object', 
          description: 'Optional routing configuration',
          default: {}
        }
      },
      handler: async (params: any) => {
        const result = await this.orchestratorService.dispatchTask(
          params.task, 
          params.routing
        );
        return {
          success: result.success,
          taskId: result.taskId,
          output: result.output,
          duration: result.duration,
          error: result.error?.message
        };
      }
    });

    // Dispatch to specific agent tool
    api.registerTool?.({
      name: 'harness:dispatch_to_agent',
      description: 'Dispatch a task to a specific agent by ID',
      parameters: {
        agentId: { 
          type: 'string', 
          description: 'Target agent ID' 
        },
        task: { 
          type: 'object', 
          description: 'Task object' 
        }
      },
      handler: async (params: any) => {
        const result = await this.orchestratorService.dispatchToAgent(
          params.task, 
          params.agentId
        );
        return {
          success: result.success,
          taskId: result.taskId,
          output: result.output,
          duration: result.duration,
          error: result.error?.message
        };
      }
    });

    // Handoff tool
    api.registerTool?.({
      name: 'harness:agent_handoff',
      description: 'Perform handoff from one agent to another',
      parameters: {
        fromAgentId: { 
          type: 'string', 
          description: 'Source agent ID' 
        },
        toAgentId: { 
          type: 'string', 
          description: 'Target agent ID' 
        },
        context: { 
          type: 'object', 
          description: 'Handoff context',
          default: {}
        }
      },
      handler: async (params: any) => {
        await this.orchestratorService.handoff(
          params.fromAgentId, 
          params.toAgentId,
          params.context
        );
        return {
          success: true,
          fromAgentId: params.fromAgentId,
          toAgentId: params.toAgentId
        };
      }
    });

    // List agents tool
    api.registerTool?.({
      name: 'harness:list_agents',
      description: 'List all registered agents',
      parameters: {
        filter: { 
          type: 'object', 
          description: 'Optional filter criteria',
          default: {}
        }
      },
      handler: async (params: any) => {
        const agents = this.orchestratorService.listAgents(params.filter);
        return {
          success: true,
          count: agents.length,
          agents: agents.map(a => ({
            id: a.id,
            name: a.config.name,
            status: a.status,
            capabilities: a.config.capabilities.map(c => c.name)
          }))
        };
      }
    });

    // Get agent tool
    api.registerTool?.({
      name: 'harness:get_agent',
      description: 'Get details of a specific agent',
      parameters: {
        agentId: { 
          type: 'string', 
          description: 'Agent ID' 
        }
      },
      handler: async (params: any) => {
        const agent = this.orchestratorService.getAgent(params.agentId);
        if (!agent) {
          return { success: false, error: 'Agent not found' };
        }
        return {
          success: true,
          agent: {
            id: agent.id,
            name: agent.config.name,
            status: agent.status,
            capabilities: agent.config.capabilities,
            metrics: agent.metrics
          }
        };
      }
    });

    // Get metrics tool
    api.registerTool?.({
      name: 'harness:get_metrics',
      description: 'Get orchestrator metrics',
      parameters: {},
      handler: async () => {
        const metrics = this.orchestratorService.getMetrics();
        return {
          success: true,
          metrics
        };
      }
    });
  }
}

// Export singleton instance
export const harnessOrchestrator = new HarnessOrchestratorPlugin();
export default {
  id: 'openclaw-harness-orchestrator',
  name: 'OpenClaw Harness Orchestrator',
  version: harnessOrchestrator.version,
  description: 'Multi-Agent coordination and task dispatching',
  register: (api: any) => harnessOrchestrator.register(api),
};
