/**
 * OpenClaw Harness Orchestrator - Type Definitions
 * 
 * Comprehensive type definitions for multi-Agent coordination.
 */

// Mock PluginContext for standalone testing
export interface PluginContext {
  api: {
    registerService: (service: any) => void;
    registerHttpRoute?: (route: any) => void;
    registerCommand?: (command: any) => void;
    registerHook?: (hook: string, handler: Function) => void;
    registerTool?: (tool: any) => void;
    on?: (event: string, handler: Function) => void;
    emit?: (event: string, payload: any) => void;
    executeAgent?: (agentId: string, input: any, options?: any) => Promise<any>;
    generate?: (options: any) => Promise<any>;
  };
}

export interface OpenClawPlugin {
  name: string;
  version: string;
  init: (context: PluginContext) => Promise<void>;
}

// ==================== Agent Types ====================

export interface AgentConfig {
  id: string;
  name: string;
  description: string;
  capabilities: Capability[];
  model?: {
    provider: string;
    model: string;
    temperature?: number;
    maxTokens?: number;
  };
  tools?: string[];
  memory?: {
    type: string;
    config?: Record<string, any>;
  };
  guardrails?: {
    enabled: boolean;
    config?: Record<string, any>;
  };
  metadata?: Record<string, any>;
}

export interface Capability {
  name: string;
  description: string;
  parameters?: ParameterSchema;
  requiredTools?: string[];
}

export interface ParameterSchema {
  type: 'object';
  properties: Record<string, {
    type: string;
    description?: string;
    enum?: string[];
  }>;
  required?: string[];
}

export interface AgentHandle {
  id: string;
  config: AgentConfig;
  status: AgentStatus;
  metrics: AgentMetrics;
  execute: (task: Task) => Promise<TaskResult>;
  receiveHandoff?: (context: HandoffContext) => Promise<void>;
  receiveBroadcast?: (message: BroadcastMessage) => Promise<void>;
}

export type AgentStatus = 
  | 'idle' 
  | 'busy' 
  | 'error' 
  | 'offline' 
  | 'handed-off' 
  | 'active';

export interface AgentMetrics {
  tasksCompleted: number;
  tasksFailed: number;
  averageResponseTime: number;
  lastActive: Date;
  totalTokensUsed: number;
}

// ==================== Task Types ====================

export interface Task {
  id: string;
  type: string;
  description: string;
  input: any;
  priority: TaskPriority;
  deadline?: Date;
  dependencies?: string[];
  metadata?: Record<string, any>;
  context?: any;
}

export type TaskPriority = 'low' | 'medium' | 'high' | 'critical';

export interface TaskResult {
  taskId: string;
  success: boolean;
  output?: any;
  error?: Error;
  duration: number;
  tokensUsed?: number;
  metadata?: Record<string, any>;
}

export interface TaskAssignment {
  taskId: string;
  agentId: string;
  assignedAt: Date;
  deadline?: Date;
}

// ==================== Routing Types ====================

export type RoutingStrategy = 
  | 'capability-match' 
  | 'round-robin' 
  | 'load-balance' 
  | 'cost-optimize' 
  | 'performance-optimize'
  | 'custom';

export interface RoutingConfig {
  strategy: RoutingStrategy;
  customSelector?: (agents: AgentHandle[], task: Task) => AgentHandle | undefined;
  fallbackStrategy?: RoutingStrategy;
  timeout?: number;
}

export interface RoutingDecision {
  agentId: string;
  confidence: number;
  reason: string;
  alternatives: string[];
}

// ==================== Handoff Types ====================

export interface HandoffContext {
  sourceAgentId: string;
  targetAgentId: string;
  checkpoint: AgentCheckpoint;
  summary: string;
  pendingTasks: Task[];
  sharedMemory: SharedMemory;
  metadata?: Record<string, any>;
  reason?: string;
}

export interface AgentCheckpoint {
  state: any;
  conversationHistory: Message[];
  contextVariables: Record<string, any>;
  timestamp: Date;
}

export interface SharedMemory {
  entries: MemoryEntry[];
  accessControl: AccessControl;
}

export interface MemoryEntry {
  key: string;
  value: any;
  createdBy: string;
  createdAt: Date;
  ttl?: number;
}

export interface AccessControl {
  read: string[];
  write: string[];
}

export interface Message {
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: Date;
  metadata?: Record<string, any>;
}

// ==================== Broadcast Types ====================

export interface BroadcastMessage {
  id: string;
  type: string;
  payload: any;
  senderId: string;
  targetAgents?: string[]; // undefined = broadcast to all
  timestamp: Date;
  priority: TaskPriority;
}

// ==================== Coordination Types ====================

export interface CoordinationPattern {
  type: 'supervisor' | 'decentralized' | 'hierarchical' | 'pipeline';
  config: Record<string, any>;
}

export interface SupervisorConfig {
  supervisorAgentId: string;
  workerAgentIds: string[];
  delegationStrategy: 'auto' | 'manual';
  maxIterations: number;
}

export interface PipelineConfig {
  stages: PipelineStage[];
  errorHandling: 'stop' | 'skip' | 'retry';
}

export interface PipelineStage {
  id: string;
  agentId: string;
  inputTransform?: string;
  outputTransform?: string;
}

// ==================== Service Interfaces ====================

export interface OrchestratorService {
  // Agent Management
  registerAgent(config: AgentConfig): Promise<AgentHandle>;
  unregisterAgent(agentId: string): void;
  getAgent(agentId: string): AgentHandle | undefined;
  listAgents(filter?: AgentFilter): AgentHandle[];
  updateAgent(agentId: string, updates: Partial<AgentConfig>): void;
  
  // Task Management
  dispatchTask(task: Task, routing?: RoutingConfig): Promise<TaskResult>;
  dispatchToAgent(task: Task, agentId: string): Promise<TaskResult>;
  broadcastTask(task: Task, targetAgents?: string[]): Promise<TaskResult[]>;
  getTaskStatus(taskId: string): TaskStatus;
  cancelTask(taskId: string): void;
  
  // Coordination
  handoff(fromAgentId: string, toAgentId: string, context: HandoffContext): Promise<void>;
  broadcast(message: BroadcastMessage): Promise<void>;
  createCoordination(pattern: CoordinationPattern): Coordination;
  
  // Monitoring
  getMetrics(): OrchestratorMetrics;
  getAgentMetrics(agentId: string): AgentMetrics;
}

export interface Coordination {
  id: string;
  pattern: CoordinationPattern;
  start(): Promise<void>;
  stop(): Promise<void>;
  getStatus(): CoordinationStatus;
}

// ==================== Filter Types ====================

export interface AgentFilter {
  status?: AgentStatus;
  capabilities?: string[];
  hasTools?: string[];
}

export interface TaskStatus {
  taskId: string;
  status: 'pending' | 'assigned' | 'in-progress' | 'completed' | 'failed' | 'cancelled';
  assignedAgent?: string;
  progress: number;
  startTime?: Date;
  endTime?: Date;
}

export interface CoordinationStatus {
  status: 'running' | 'paused' | 'stopped' | 'error';
  activeAgents: string[];
  pendingTasks: number;
  completedTasks: number;
}

// ==================== Metrics Types ====================

export interface OrchestratorMetrics {
  totalAgents: number;
  activeAgents: number;
  totalTasks: number;
  completedTasks: number;
  failedTasks: number;
  averageTaskDuration: number;
  queueDepth: number;
}

// ==================== Plugin Interface ====================

export interface HarnessOrchestratorPlugin extends OpenClawPlugin {
  orchestratorService: OrchestratorService;
}

// ==================== Utility Types ====================

export type TaskStatusType = 'pending' | 'assigned' | 'in-progress' | 'completed' | 'failed' | 'cancelled';
export type CoordinationType = 'supervisor' | 'decentralized' | 'hierarchical' | 'pipeline';
