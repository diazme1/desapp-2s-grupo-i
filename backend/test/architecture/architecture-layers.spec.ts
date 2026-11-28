import { ARCHITECTURE_EXCEPTIONS } from './architecture-exceptions';
import {
  collectBackendSourceFiles,
  collectDependencies,
  type DependencyEdge,
} from './architecture-graph';
import {
  findLayerViolations,
  formatLayerViolations,
  type ArchitectureException,
} from './architecture-rules';

function edge(from: string, to: string): DependencyEdge {
  return { from, to, kind: 'import' };
}

describe('reglas arquitectónicas de capas', () => {
  it('permite dependencias entre capas compatibles', () => {
    const dependencies = [
      edge('src/players/players.controller.ts', 'src/players/catalogo-jugadores.service.ts'),
      edge('src/players/catalogo-jugadores.service.ts', 'src/players/players.repository.ts'),
      edge('src/players/domain/jugador.ts', 'src/players/domain/equipo.ts'),
      edge('src/players/adapters/who-scored.adapter.ts', 'external:node:crypto'),
    ];

    expect(findLayerViolations(dependencies, [])).toEqual([]);
  });

  it('rechaza dependencias de Controllers directas a infraestructura', () => {
    const violations = findLayerViolations(
      [
        edge('src/players/players.controller.ts', 'src/players/players.repository.ts'),
        edge('src/players/players.controller.ts', 'src/players/persistence/jugador.entity.ts'),
        edge('src/players/players.controller.ts', 'src/players/adapters/whoscored/whoscored.adapter.ts'),
        edge('src/players/players.controller.ts', 'external:typeorm'),
        edge('src/players/players.controller.ts', 'src/database/database.module.ts'),
      ],
      [],
    );

    expect(violations).toHaveLength(5);
    const report = formatLayerViolations(violations);
    expect(violations.every(({ ruleId }) => ruleId === 'controller-no-infrastructure')).toBe(true);
    expect(report).toContain('controller-no-infrastructure');
    expect(report).toContain('src/players/players.controller.ts');
    expect(report).toContain('src/players/persistence/jugador.entity.ts');
  });

  it('rechaza dependencias de dominio hacia framework, persistencia y repositories', () => {
    const violations = findLayerViolations(
      [
        edge('src/players/domain/jugador.ts', 'external:@nestjs/common'),
        edge('src/players/domain/jugador.ts', 'external:typeorm'),
        edge('src/players/domain/jugador.ts', 'src/players/players.repository.ts'),
      ],
      [],
    );

    expect(violations).toHaveLength(3);
    expect(violations.every(({ ruleId }) => ruleId === 'domain-no-infrastructure')).toBe(true);
  });

  it('rechaza dependencias de Services hacia persistencia o Controllers', () => {
    const violations = findLayerViolations(
      [
        edge('src/players/catalogo-jugadores.service.ts', 'src/players/persistence/jugador.entity.ts'),
        edge('src/players/catalogo-jugadores.service.ts', 'external:typeorm'),
        edge('src/players/catalogo-jugadores.service.ts', 'src/players/players.controller.ts'),
      ],
      [],
    );

    expect(violations).toHaveLength(3);
    expect(violations.every(({ ruleId }) => ruleId === 'service-no-persistence')).toBe(true);
  });

  it('acepta solo la dependencia exacta declarada como excepción', () => {
    const exceptions: ArchitectureException[] = [
      {
        ruleId: 'domain-no-infrastructure',
        from: 'src/market/orders/domain/orden-compra.ts',
        to: 'src/market/orders/orders.repository.ts',
        reason: 'Excepción de baseline',
      },
    ];
    const violations = findLayerViolations(
      [
        edge('src/market/orders/domain/orden-compra.ts', 'src/market/orders/orders.repository.ts'),
        edge('src/market/orders/domain/orden-compra.ts', 'src/market/orders/persistence/orden.entity.ts'),
      ],
      exceptions,
    );

    expect(violations).toHaveLength(1);
    expect(violations[0]).toMatchObject({
      from: 'src/market/orders/domain/orden-compra.ts',
      to: 'src/market/orders/persistence/orden.entity.ts',
    });
  });

  it('permite el baseline registrado sin añadir infracciones', () => {
    const sourceFiles = collectBackendSourceFiles();
    const dependencies = collectDependencies(sourceFiles);
    const violations = findLayerViolations(dependencies, ARCHITECTURE_EXCEPTIONS);
    const dependencyPairs = new Set(dependencies.map(({ from, to }) => `${from}|${to}`));

    expect(sourceFiles.length).toBeGreaterThan(0);
    expect(
      ARCHITECTURE_EXCEPTIONS.every(({ from, to }) => dependencyPairs.has(`${from}|${to}`)),
    ).toBe(true);
    expect(violations).toEqual([]);
  });
});
