# HaloCloset 2.0 branch consolidation

The primary development branch is [feature/halocloset-2.0](https://github.com/ezcodeofc/halocloset-tracker/tree/feature/halocloset-2.0). The branch and the lightweight [checkpoint/phase-5c](https://github.com/ezcodeofc/halocloset-tracker/tree/checkpoint/phase-5c) tag were first published at approved commit `623c93703c485b17d2fe9c11e366bacf602e7665`, tree `66b3e147da080208fd256cb9c05100eb6779bdba`. The documentation-only handover commit on the feature branch is the Phase 6 starting point.

| Previous branch                             | Approved tip                               | PR                                                           | Disposition                        |
| ------------------------------------------- | ------------------------------------------ | ------------------------------------------------------------ | ---------------------------------- |
| `ezcodeofc/halocloset-2-ui`                 | `8aee6aa2ddd1863fc8f3f291568138ae3f0ffc0a` | [#1](https://github.com/ezcodeofc/halocloset-tracker/pull/1) | Local and remote refs removed      |
| `ezcodeofc/halocloset-2-home`               | `13e12d2c37df58e485f4cee4f5455615d33c8561` | [#2](https://github.com/ezcodeofc/halocloset-tracker/pull/2) | Local and remote refs removed      |
| `ezcodeofc/halocloset-2-stock`              | `01bb8e992900d87777636d9e353090e3030b4aff` | [#3](https://github.com/ezcodeofc/halocloset-tracker/pull/3) | Local and remote refs removed      |
| `ezcodeofc/halocloset-2-sales`              | `0059fd795861125394ae07e1ef35f2d0dcc213b1` | [#4](https://github.com/ezcodeofc/halocloset-tracker/pull/4) | Local and remote refs removed      |
| `ezcodeofc/halocloset-2-more`               | `10bd35d31dd069fd46292cc5830816fdf735de79` | [#5](https://github.com/ezcodeofc/halocloset-tracker/pull/5) | Local and remote refs removed      |
| `ezcodeofc/halocloset-2-reports`            | `cbb22ce2cedcd83ec5e99b2fa229474362b6122f` | [#6](https://github.com/ezcodeofc/halocloset-tracker/pull/6) | Local and remote refs removed      |
| `ezcodeofc/halocloset-2-insights`           | `1488b51ed0ea79f7dd482e809198d3fe754015e3` | [#7](https://github.com/ezcodeofc/halocloset-tracker/pull/7) | Local and remote refs removed      |
| `ezcodeofc/halocloset-egress-hotfix`        | `744eaba1b8bc9f23de55c127a10f11deb464511c` | [#8](https://github.com/ezcodeofc/halocloset-tracker/pull/8) | Retained with its checkout         |
| `ezcodeofc/halocloset-2-egress-integration` | `623c93703c485b17d2fe9c11e366bacf602e7665` | [#9](https://github.com/ezcodeofc/halocloset-tracker/pull/9) | Retained as the approved reference |

The seven removed tips, the Phase 5B checkpoint and production `main` are ancestors of the tagged Phase 5C commit. The approved egress hotfix is in production main's ancestry. Drafts closed in order #9, #7, #6, #5, #4, #3, #2, #1, with a comment linking the retained history. PR #8 remains merged. The primary worktree moved to the new feature branch. All five existing worktrees and local evidence were preserved.

Production `main` points to `15b18d3417ec053a02788455184975a2d924d1a9`. The live alias resolves to READY deployment `dpl_9wP2TsP4BhEjSDZcShJZXamZ7ixm`.

Commit and push approved development to the feature branch and tag significant checkpoints. Use short-lived branches for work that benefits from separate validation. Once HaloCloset 2.0 is ready, open a consolidated release PR into `main`. Production hotfixes continue through a separate review and manual release from stable main, followed by integration into the feature branch. [Development checkpoint](halocloset-2-progress.md) · [Manual release procedure](../README.md#prepare-an-explicitly-approved-production-release)
