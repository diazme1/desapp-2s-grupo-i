import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

export interface DependencyEdge {
  from: string;
  to: string;
  kind: 'import' | 'export' | 'dynamic-import' | 'import-type';
}

export interface ModuleEdge {
  from: string;
  to: string;
}

const backendRoot = path.resolve(__dirname, '../..');
const sourceRoot = path.join(backendRoot, 'src');
const tsconfigPath = path.join(backendRoot, 'tsconfig.json');

function slash(value: string): string {
  return value.split(path.sep).join('/');
}

function isWithin(parent: string, candidate: string): boolean {
  const relative = path.relative(parent, candidate);
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

function readCompilerOptions(): ts.CompilerOptions {
  const config = ts.readConfigFile(tsconfigPath, ts.sys.readFile);
  if (config.error) {
    throw new Error(`No se pudo leer ${slash(path.relative(backendRoot, tsconfigPath))}: ${ts.flattenDiagnosticMessageText(config.error.messageText, '\n')}`);
  }
  return ts.parseJsonConfigFileContent(config.config, ts.sys, backendRoot).options;
}

const compilerOptions = readCompilerOptions();

export function collectBackendSourceFiles(root = sourceRoot): string[] {
  const files: string[] = [];

  function visit(directory: string): void {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const entryPath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        visit(entryPath);
      } else if (entry.isFile() && entry.name.endsWith('.ts') && !entry.name.endsWith('.spec.ts')) {
        files.push(path.resolve(entryPath));
      }
    }
  }

  visit(root);
  return files.sort();
}

function normalizeTarget(sourceFile: string, moduleSpecifier: string): string {
  const resolved = ts.resolveModuleName(moduleSpecifier, sourceFile, compilerOptions, ts.sys).resolvedModule;
  if (!resolved) return `external:${moduleSpecifier}`;

  const resolvedPath = path.resolve(resolved.resolvedFileName);
  if (isWithin(sourceRoot, resolvedPath)) {
    return slash(path.relative(backendRoot, resolvedPath));
  }

  return `external:${moduleSpecifier}`;
}

function moduleSpecifierText(node: ts.Expression | undefined): string | undefined {
  return node && ts.isStringLiteralLike(node) ? node.text : undefined;
}

export function collectDependencies(files = collectBackendSourceFiles()): DependencyEdge[] {
  const edges = new Map<string, DependencyEdge>();

  for (const absolutePath of files) {
    const source = ts.createSourceFile(
      absolutePath,
      fs.readFileSync(absolutePath, 'utf8'),
      ts.ScriptTarget.Latest,
      true,
    );
    const from = slash(path.relative(backendRoot, absolutePath));

    function add(moduleSpecifier: string | undefined, kind: DependencyEdge['kind']): void {
      if (!moduleSpecifier) return;
      const to = normalizeTarget(absolutePath, moduleSpecifier);
      edges.set(`${from}|${to}|${kind}`, { from, to, kind });
    }

    function visit(node: ts.Node): void {
      if (ts.isImportDeclaration(node)) {
        add(moduleSpecifierText(node.moduleSpecifier), 'import');
      } else if (ts.isExportDeclaration(node)) {
        add(moduleSpecifierText(node.moduleSpecifier), 'export');
      } else if (
        ts.isCallExpression(node) &&
        node.expression.kind === ts.SyntaxKind.ImportKeyword
      ) {
        add(moduleSpecifierText(node.arguments[0]), 'dynamic-import');
      } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
        add(moduleSpecifierText(node.argument.literal), 'import-type');
      }

      ts.forEachChild(node, visit);
    }

    visit(source);
  }

  return [...edges.values()].sort((left, right) =>
    `${left.from}|${left.to}|${left.kind}`.localeCompare(`${right.from}|${right.to}|${right.kind}`),
  );
}

function moduleBindings(source: ts.SourceFile, absolutePath: string): Map<string, string> {
  const bindings = new Map<string, string>();

  for (const statement of source.statements) {
    if (!ts.isImportDeclaration(statement)) continue;
    const specifier = moduleSpecifierText(statement.moduleSpecifier);
    if (!specifier || !statement.importClause?.namedBindings || !ts.isNamedImports(statement.importClause.namedBindings)) {
      continue;
    }

    const target = normalizeTarget(absolutePath, specifier);
    if (!target.startsWith('src/') || !target.endsWith('.module.ts')) continue;

    for (const element of statement.importClause.namedBindings.elements) {
      bindings.set(element.name.text, target);
    }
  }

  return bindings;
}

function getNestModuleImports(source: ts.SourceFile, bindings: Map<string, string>): string[] {
  const targets = new Set<string>();
  const classes = source.statements.filter(ts.isClassDeclaration);

  for (const declaration of classes) {
    const decorators = ts.canHaveDecorators(declaration) ? ts.getDecorators(declaration) ?? [] : [];
    for (const decorator of decorators) {
      if (!ts.isCallExpression(decorator.expression) || !ts.isIdentifier(decorator.expression.expression)) continue;
      if (decorator.expression.expression.text !== 'Module') continue;

      const argument = decorator.expression.arguments[0];
      if (!argument || !ts.isObjectLiteralExpression(argument)) continue;
      const importsProperty = argument.properties.find((property) =>
        ts.isPropertyAssignment(property) && ts.isIdentifier(property.name) && property.name.text === 'imports',
      );
      if (!importsProperty || !ts.isPropertyAssignment(importsProperty) || !ts.isArrayLiteralExpression(importsProperty.initializer)) continue;

      for (const element of importsProperty.initializer.elements) {
        if (ts.isIdentifier(element)) {
          const target = bindings.get(element.text);
          if (target) targets.add(target);
        }
      }
    }
  }

  return [...targets].sort();
}

export function collectNestModuleEdges(files = collectBackendSourceFiles()): ModuleEdge[] {
  const moduleFiles = files.filter((file) => file.endsWith('.module.ts'));
  const excluded = new Set(['src/app.module.ts', 'src/database/database.module.ts']);
  const edges: ModuleEdge[] = [];

  for (const absolutePath of moduleFiles) {
    const from = slash(path.relative(backendRoot, absolutePath));
    if (excluded.has(from)) continue;

    const source = ts.createSourceFile(
      absolutePath,
      fs.readFileSync(absolutePath, 'utf8'),
      ts.ScriptTarget.Latest,
      true,
    );
    const bindings = moduleBindings(source, absolutePath);
    for (const to of getNestModuleImports(source, bindings)) {
      if (!excluded.has(to)) edges.push({ from, to });
    }
  }

  return edges.sort((left, right) => `${left.from}|${left.to}`.localeCompare(`${right.from}|${right.to}`));
}

function canonicalCycle(cycle: string[]): string[] {
  const nodes = cycle.slice(0, -1);
  const rotations = nodes.map((_, index) => [...nodes.slice(index), ...nodes.slice(0, index)]);
  rotations.sort((left, right) => left.join('|').localeCompare(right.join('|')));
  const canonical = rotations[0] ?? nodes;
  return [...canonical, canonical[0]];
}

export function findModuleCycles(edges: ModuleEdge[]): string[][] {
  const graph = new Map<string, Set<string>>();
  for (const { from, to } of edges) {
    if (!graph.has(from)) graph.set(from, new Set());
    if (!graph.has(to)) graph.set(to, new Set());
    graph.get(from)?.add(to);
  }

  const visited = new Set<string>();
  const active = new Set<string>();
  const stack: string[] = [];
  const cycles = new Map<string, string[]>();

  function visit(node: string): void {
    if (visited.has(node)) return;
    visited.add(node);
    active.add(node);
    stack.push(node);

    for (const target of graph.get(node) ?? []) {
      if (active.has(target)) {
        const start = stack.indexOf(target);
        const cycle = canonicalCycle([...stack.slice(start), target]);
        cycles.set(cycle.join(' -> '), cycle);
      } else {
        visit(target);
      }
    }

    stack.pop();
    active.delete(node);
  }

  for (const node of graph.keys()) visit(node);
  return [...cycles.values()].sort((left, right) => left.join(' -> ').localeCompare(right.join(' -> ')));
}
