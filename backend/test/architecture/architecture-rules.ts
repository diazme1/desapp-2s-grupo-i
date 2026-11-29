import type { DependencyEdge } from './architecture-graph';

export type ArchitectureRuleId =
  | 'controller-no-infrastructure'
  | 'domain-no-infrastructure'
  | 'service-no-persistence';

export interface ArchitectureException {
  ruleId: ArchitectureRuleId;
  from: string;
  to: string;
  reason: string;
}

export interface ArchitectureViolation {
  ruleId: ArchitectureRuleId;
  from: string;
  to: string;
  message: string;
}

function hasSegment(filePath: string, segment: string): boolean {
  return filePath.split('/').includes(segment);
}

function isRepository(filePath: string): boolean {
  return filePath.endsWith('.repository.ts');
}

function isController(filePath: string): boolean {
  return filePath.endsWith('.controller.ts');
}

function isService(filePath: string): boolean {
  return filePath.endsWith('.service.ts');
}

function isApplicationFramework(target: string): boolean {
  return target.startsWith('external:@nestjs/') || target === 'external:@nestjs';
}

function isPersistencePackage(target: string): boolean {
  return target === 'external:typeorm' || target.startsWith('external:@nestjs/typeorm');
}

function isTransportPackage(target: string): boolean {
  return (
    target === 'external:express' ||
    target === 'external:fastify' ||
    target === 'external:http' ||
    target === 'external:https' ||
    target === 'external:node:http' ||
    target === 'external:node:https'
  );
}

function isControllerInfrastructure(edge: DependencyEdge): boolean {
  if (!edge.from.endsWith('.controller.ts')) return false;
  return (
    isPersistencePackage(edge.to) ||
    hasSegment(edge.to, 'persistence') ||
    hasSegment(edge.to, 'adapters') ||
    (edge.to.startsWith('src/') && edge.to.endsWith('/database/database.module.ts')) ||
    isRepository(edge.to)
  );
}

function isDomainInfrastructure(edge: DependencyEdge): boolean {
  if (!hasSegment(edge.from, 'domain')) return false;
  return (
    isApplicationFramework(edge.to) ||
    isPersistencePackage(edge.to) ||
    isTransportPackage(edge.to) ||
    hasSegment(edge.to, 'persistence') ||
    hasSegment(edge.to, 'adapters') ||
    hasSegment(edge.to, 'database') ||
    isRepository(edge.to) ||
    isController(edge.to) ||
    isService(edge.to)
  );
}

function isServicePersistence(edge: DependencyEdge): boolean {
  if (!isService(edge.from)) return false;
  return (
    isPersistencePackage(edge.to) ||
    hasSegment(edge.to, 'persistence') ||
    (edge.to.startsWith('src/') && edge.to.endsWith('/database/database.module.ts')) ||
    isController(edge.to)
  );
}

const rules: Array<{
  id: ArchitectureRuleId;
  message: string;
  matches: (edge: DependencyEdge) => boolean;
}> = [
  {
    id: 'controller-no-infrastructure',
    message: 'Un Controller no debe depender directamente de repositories, persistencia ni adapters.',
    matches: isControllerInfrastructure,
  },
  {
    id: 'domain-no-infrastructure',
    message: 'El dominio no debe depender del framework, transporte, persistencia, repositories ni capas de aplicación.',
    matches: isDomainInfrastructure,
  },
  {
    id: 'service-no-persistence',
    message: 'Un Service no debe depender directamente de persistencia, TypeORM o Controllers.',
    matches: isServicePersistence,
  },
];

function exceptionKey(ruleId: ArchitectureRuleId, from: string, to: string): string {
  return `${ruleId}|${from}|${to}`;
}

export function findLayerViolations(
  dependencies: DependencyEdge[],
  exceptions: ArchitectureException[],
): ArchitectureViolation[] {
  const exceptionKeys = new Set(
    exceptions.map((exception) => exceptionKey(exception.ruleId, exception.from, exception.to)),
  );
  const violations = new Map<string, ArchitectureViolation>();

  for (const edge of dependencies) {
    for (const rule of rules) {
      if (!rule.matches(edge)) continue;
      if (exceptionKeys.has(exceptionKey(rule.id, edge.from, edge.to))) continue;

      const violation: ArchitectureViolation = {
        ruleId: rule.id,
        from: edge.from,
        to: edge.to,
        message: rule.message,
      };
      violations.set(exceptionKey(rule.id, edge.from, edge.to), violation);
    }
  }

  return [...violations.values()].sort((left, right) =>
    `${left.ruleId}|${left.from}|${left.to}`.localeCompare(`${right.ruleId}|${right.from}|${right.to}`),
  );
}

export function formatLayerViolations(violations: ArchitectureViolation[]): string {
  return violations
    .map(({ ruleId, from, to, message }) => `${ruleId}: ${from} -> ${to}: ${message}`)
    .join('\n');
}
