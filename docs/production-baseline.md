# Initial GitHub production baseline

The initial `main` branch carries the Edit sale release deployed on 2 December 2026. The cross-device setup commit follows the sanitised production source commit. It adds repository documentation and local ignore rules.

| Source                      | Commit                                     |
| --------------------------- | ------------------------------------------ |
| Original production source  | `38d6d0db2b28ab5964e97940fb21b4c5bc462ce5` |
| Sanitised production source | `dc7c9e50b7751a504eb447002f65335ce5d8d2c8` |

The migration `supabase/migrations/20261202192100_sale_price_correction.sql` is included alongside its two predecessors. The application, migrations, tests and dependency lockfile match the released source byte for byte. The sanitised Next.js configuration removes a device-specific development origin.
