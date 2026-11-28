import { collectNestModuleEdges, findModuleCycles, type ModuleEdge } from './architecture-graph';

describe('dependencias entre módulos NestJS', () => {
  it('no reporta ciclos cuando el grafo es acíclico', () => {
    const edges: ModuleEdge[] = [
      { from: 'src/auth/auth.module.ts', to: 'src/users/users.module.ts' },
      { from: 'src/users/users.module.ts', to: 'src/database/database.module.ts' },
    ];

    expect(findModuleCycles(edges)).toEqual([]);
  });

  it('identifica los módulos que forman un ciclo', () => {
    const edges: ModuleEdge[] = [
      { from: 'src/auth/auth.module.ts', to: 'src/users/users.module.ts' },
      { from: 'src/users/users.module.ts', to: 'src/market/market.module.ts' },
      { from: 'src/market/market.module.ts', to: 'src/auth/auth.module.ts' },
    ];

    expect(findModuleCycles(edges)).toEqual([
      [
        'src/auth/auth.module.ts',
        'src/users/users.module.ts',
        'src/market/market.module.ts',
        'src/auth/auth.module.ts',
      ],
    ]);
  });

  it('no encuentra ciclos en los imports de módulos actuales', () => {
    const edges = collectNestModuleEdges();

    expect(edges.length).toBeGreaterThan(0);
    expect(findModuleCycles(edges)).toEqual([]);
  });
});
