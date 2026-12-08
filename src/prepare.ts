import { parseChangeLogOrExit } from './change-parser.js';
import type { ParsedChangelog } from './change-parser.js';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import type { Solution } from './plan.js';
import { planVersionBumps, saveSolution } from './plan.js';
import { dirname, join } from 'node:path';
// eslint-disable-next-line n/no-missing-import
import { readJSONSync, writeJSONSync } from './util.js';

const changelogPreamblePattern = /#.*Changelog.*$/i;

export function updateChangelog(
  newChangelogContent: string,
  solution: Solution,
): string {
  const targetChangelogFile = './CHANGELOG.md';
  const oldChangelogContent = readFileSync(targetChangelogFile, 'utf8').split(
    '\n',
  );

  if (!changelogPreamblePattern.test(oldChangelogContent[0])) {
    process.stderr.write(
      `Cannot parse existing changelog. Expected it to match:\n${changelogPreamblePattern}\n`,
    );
    process.exit(-1);
  }

  const [firstNewLine, ...restNewLines] = newChangelogContent
    .trim()
    .split('\n');

  const newOutput =
    firstNewLine +
    '\n\n' +
    versionSummary(solution) +
    '\n' +
    restNewLines.join('\n') +
    '\n';
  writeFileSync(
    targetChangelogFile,
    oldChangelogContent[0] +
      '\n\n' +
      newOutput +
      oldChangelogContent.slice(1).join('\n'),
  );
  return newOutput;
}

function versionSummary(solution: Solution): string {
  const result: string[] = [];
  for (const [pkgName, entry] of solution) {
    if (entry.impact) {
      result.push(`* ${pkgName} ${entry.newVersion} (${entry.impact})`);
    }
  }
  return result.join('\n');
}

function packageChangelogSections(
  changelog: string,
  packageName: string,
  includeOther: boolean,
): string[] {
  const lines = changelog.trim().split('\n');
  const sections: string[] = [];
  let index = 0;

  while (index < lines.length) {
    const heading = lines[index];
    if (!heading.startsWith('#### ')) {
      index++;
      continue;
    }

    index++;
    const packageLines: string[] = [];
    while (
      index < lines.length &&
      !lines[index].startsWith('#### ') &&
      !lines[index].startsWith('## ')
    ) {
      const line = lines[index];
      if (line.startsWith('* ')) {
        const packages = [...line.matchAll(/`([^`]+)`/g)].map(
          ([, name]) => name,
        );
        const isOther = line === '* Other';
        const entries: string[] = [];
        index++;
        while (
          index < lines.length &&
          !lines[index].startsWith('* ') &&
          !lines[index].startsWith('#### ') &&
          !lines[index].startsWith('## ')
        ) {
          entries.push(lines[index]);
          index++;
        }

        if (packages.includes(packageName) || (includeOther && isOther)) {
          packageLines.push(`* \`${packageName}\``, ...entries);
        }
      } else {
        index++;
      }
    }

    while (packageLines.at(-1) === '') {
      packageLines.pop();
    }
    if (packageLines.length > 0) {
      sections.push(`${heading}\n${packageLines.join('\n')}`);
    }
  }

  return sections;
}

function packageChangelogPath(
  packageName: string,
  pkgJSONPath: string,
): string {
  const packageDir = dirname(pkgJSONPath);
  if (packageDir === '.') {
    return `./CHANGELOG.${packageName.replaceAll('/', '-')}.md`;
  }
  return join(packageDir, 'CHANGELOG.md');
}

export function updatePackageChangelogs(
  changelog: string,
  changes: ParsedChangelog,
  solution: Solution,
  singlePackage?: string,
): void {
  const changedPackages = new Set(
    changes.sections.flatMap((section) =>
      'packages' in section ? section.packages : [],
    ),
  );
  if (singlePackage) {
    changedPackages.add(singlePackage);
  }
  const releaseHeading = changelog.trim().split('\n')[0];

  for (const [packageName, entry] of solution) {
    if (!entry.impact || !changedPackages.has(packageName)) {
      continue;
    }

    const sections = packageChangelogSections(
      changelog,
      packageName,
      packageName === singlePackage,
    );
    if (sections.length === 0) {
      continue;
    }

    const targetChangelogFile = packageChangelogPath(
      packageName,
      entry.pkgJSONPath,
    );
    const newOutput = [
      releaseHeading,
      '',
      `* ${packageName} ${entry.newVersion} (${entry.impact})`,
      '',
      sections.join('\n\n'),
      '',
    ].join('\n');

    const oldChangelogContent = existsSync(targetChangelogFile)
      ? readFileSync(targetChangelogFile, 'utf8').split('\n')
      : [`# ${packageName} Changelog`, ''];

    if (!changelogPreamblePattern.test(oldChangelogContent[0])) {
      process.stderr.write(
        `Cannot parse existing changelog. Expected it to match:\n${changelogPreamblePattern}\n`,
      );
      process.exit(-1);
    }

    writeFileSync(
      targetChangelogFile,
      oldChangelogContent[0] +
        '\n\n' +
        newOutput +
        oldChangelogContent.slice(1).join('\n'),
    );
  }
}

function updateVersions(solution: Solution) {
  for (const entry of solution.values()) {
    if (entry.impact) {
      const pkg = readJSONSync(entry.pkgJSONPath);
      pkg.version = entry.newVersion;
      writeJSONSync(entry.pkgJSONPath, pkg, { spaces: 2 });
    }
  }
}

export async function prepare(
  newChangelogContent: string,
  singlePackage?: string,
) {
  const changes = parseChangeLogOrExit(newChangelogContent);
  const solution = planVersionBumps(changes, singlePackage);
  updateVersions(solution);
  updatePackageChangelogs(
    newChangelogContent,
    changes,
    solution,
    singlePackage,
  );
  const description = updateChangelog(newChangelogContent, solution);
  saveSolution(solution, description);
  return solution;
}
