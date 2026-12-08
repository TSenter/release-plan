import { describe, it, expect, vi } from 'vitest';

import { updateChangelog, updatePackageChangelogs } from './prepare.js';

const mocks = vi.hoisted(() => {
  return {
    existsSync: vi.fn().mockReturnValue(false),
    readFileSync: vi.fn().mockImplementation(() => ''),
    writeFileSync: vi.fn().mockImplementation(() => ''),
  };
});

vi.mock('node:fs', () => {
  return mocks;
});

describe('prepare', function () {
  describe('updateChangelog', function () {
    it('updates changelog correctly', function () {
      mocks.readFileSync.mockReturnValue(`# A Totally ficticious Changelog

## Some Old version

- added some features
- spent a lot of time trying to figure out releases (if only there was a tool to help with that)
`);
      updateChangelog(
        `## v1.0.0

- added release-plan (how did I live without it!?)
- releasing initial working version`,
        new Map([['thing', { newVersion: 'v1.0.0', impact: 'major' }]]) as any,
      );
      const [, newChangelog] = mocks.writeFileSync.mock.lastCall;
      expect(newChangelog).to.eq(`# A Totally ficticious Changelog

## v1.0.0

* thing v1.0.0 (major)

- added release-plan (how did I live without it!?)
- releasing initial working version

## Some Old version

- added some features
- spent a lot of time trying to figure out releases (if only there was a tool to help with that)
`);
    });
  });

  describe('updatePackageChangelogs', function () {
    it("writes only each package's changes to its own changelog", function () {
      const changelog = `## Release (2026-10-01)

#### :rocket: Enhancement
* \`pkg-a\`
  * [#1] Add feature to package A
* \`pkg-b\`
  * [#2] Add feature to package B

#### :bug: Bug Fix
* \`pkg-b\`
  * [#3] Fix package B

#### Committers: 1
- Contributor
`;

      updatePackageChangelogs(
        changelog,
        {
          sections: [
            {
              packages: ['pkg-a', 'pkg-b'],
              impact: 'minor',
              heading: ':rocket: Enhancement',
            },
            {
              packages: ['pkg-b'],
              impact: 'patch',
              heading: ':bug: Bug Fix',
            },
          ],
        },
        new Map([
          [
            'pkg-a',
            {
              impact: 'minor',
              oldVersion: '1.0.0',
              newVersion: '1.1.0',
              pkgJSONPath: './packages/a/package.json',
              tagName: 'latest',
              constraints: [],
            },
          ],
          [
            'pkg-b',
            {
              impact: 'minor',
              oldVersion: '1.0.0',
              newVersion: '1.1.0',
              pkgJSONPath: './packages/b/package.json',
              tagName: 'latest',
              constraints: [],
            },
          ],
        ]),
      );

      const changelogA = mocks.writeFileSync.mock.calls.find(
        ([path]) => path === 'packages/a/CHANGELOG.md',
      )?.[1] as string;
      const changelogB = mocks.writeFileSync.mock.calls.find(
        ([path]) => path === 'packages/b/CHANGELOG.md',
      )?.[1] as string;

      expect(changelogA).toContain('[#1] Add feature to package A');
      expect(changelogA).not.toContain('package B');
      expect(changelogA).not.toContain('Committers');
      expect(changelogB).toContain('[#2] Add feature to package B');
      expect(changelogB).toContain('[#3] Fix package B');
      expect(changelogB).not.toContain('package A');
    });

    it('uses a distinct filename for a root package changelog', function () {
      updatePackageChangelogs(
        `## Release (2026-10-01)

#### :bug: Bug Fix
* \`root-pkg\`
  * Fix the root package
`,
        {
          sections: [
            {
              packages: ['root-pkg'],
              impact: 'patch',
              heading: ':bug: Bug Fix',
            },
          ],
        },
        new Map([
          [
            'root-pkg',
            {
              impact: 'patch',
              oldVersion: '1.0.0',
              newVersion: '1.0.1',
              pkgJSONPath: './package.json',
              tagName: 'latest',
              constraints: [],
            },
          ],
        ]),
      );

      expect(mocks.writeFileSync.mock.calls).toContainEqual([
        './CHANGELOG.root-pkg.md',
        expect.stringContaining('# root-pkg Changelog'),
      ]);
    });

    it('includes Other changes for a single-package project', function () {
      updatePackageChangelogs(
        `## Release (2026-10-01)

#### :bug: Bug Fix
* Other
  * Fix the only package
`,
        {
          sections: [
            {
              packages: [],
              impact: 'patch',
              heading: ':bug: Bug Fix',
            },
          ],
        },
        new Map([
          [
            'single-pkg',
            {
              impact: 'patch',
              oldVersion: '1.0.0',
              newVersion: '1.0.1',
              pkgJSONPath: './package.json',
              tagName: 'latest',
              constraints: [],
            },
          ],
        ]),
        'single-pkg',
      );

      expect(mocks.writeFileSync.mock.calls).toContainEqual([
        './CHANGELOG.single-pkg.md',
        expect.stringContaining('Fix the only package'),
      ]);
    });
  });

  it('updates changelog correctly with case insensitive CHANGELOG', function () {
    mocks.readFileSync.mockReturnValue(`# A Totally ficticious CHANGELOG

## Some Old version

- added some features
- spent a lot of time trying to figure out releases (if only there was a tool to help with that)
`);
    updateChangelog(
      `## v1.0.0

- added release-plan (how did I live without it!?)
- releasing initial working version`,
      new Map([['thing', { newVersion: 'v1.0.0', impact: 'major' }]]) as any,
    );
    const [, newChangelog] = mocks.writeFileSync.mock.lastCall;
    expect(newChangelog).to.eq(`# A Totally ficticious CHANGELOG

## v1.0.0

* thing v1.0.0 (major)

- added release-plan (how did I live without it!?)
- releasing initial working version

## Some Old version

- added some features
- spent a lot of time trying to figure out releases (if only there was a tool to help with that)
`);
  });
});
