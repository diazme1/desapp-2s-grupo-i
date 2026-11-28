import type { ArchitectureException } from './architecture-rules';

export const ARCHITECTURE_EXCEPTIONS: ArchitectureException[] = [
  {
    ruleId: 'domain-no-infrastructure',
    from: 'src/market/orders/domain/orden-compra.ts',
    to: 'src/market/orders/orders.repository.ts',
    reason: 'El dominio importa un tipo de la interfaz actual de órdenes.',
  },
  {
    ruleId: 'domain-no-infrastructure',
    from: 'src/market/orders/domain/orden-mercado-reglas.ts',
    to: 'src/market/orders/orders.repository.ts',
    reason: 'El dominio importa tipos de la interfaz actual de órdenes.',
  },
  {
    ruleId: 'domain-no-infrastructure',
    from: 'src/market/orders/domain/orden-venta.ts',
    to: 'src/market/orders/orders.repository.ts',
    reason: 'El dominio importa tipos de la interfaz actual de órdenes.',
  },
  {
    ruleId: 'domain-no-infrastructure',
    from: 'src/market/portfolio/domain/portfolio.ts',
    to: 'src/market/portfolio/portfolio.repository.ts',
    reason: 'El dominio importa tipos de la interfaz actual de portfolio.',
  },
  {
    ruleId: 'service-no-persistence',
    from: 'src/ml-players/ml-prediction.service.ts',
    to: 'external:typeorm',
    reason: 'El service actual consulta persistencia directamente.',
  },
  {
    ruleId: 'service-no-persistence',
    from: 'src/ml-players/ml-prediction.service.ts',
    to: 'src/database/database.module.ts',
    reason: 'El service actual consume el token de acceso directo a la base de datos.',
  },
  {
    ruleId: 'service-no-persistence',
    from: 'src/ml-players/ml-prediction.service.ts',
    to: 'src/quotes/persistence/version-estrategia-cotizacion.entity.ts',
    reason: 'El service actual consulta una entity de otro módulo.',
  },
  {
    ruleId: 'service-no-persistence',
    from: 'src/market/orders/portfolio.service.ts',
    to: 'external:typeorm',
    reason: 'El service actual usa tipos de TypeORM para consultar portfolio.',
  },
  {
    ruleId: 'service-no-persistence',
    from: 'src/market/orders/portfolio.service.ts',
    to: 'src/database/database.module.ts',
    reason: 'El service actual consume el token de acceso directo a la base de datos.',
  },
];
