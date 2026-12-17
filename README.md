# headlamp-plugins

Headlamp Plugins for Project Capsule

[![GitHub Release](https://img.shields.io/github/v/release/projectcapsule/headlamp-plugin?include_prereleases&sort=semver)](https://github.com/projectcapsule/headlamp-plugin/releases)
[![License](https://img.shields.io/github/license/projectcapsule/headlamp-plugin)](https://github.com/projectcapsule/headlamp-plugin/blob/main/LICENSE)

A [Headlamp](https://headlamp.dev/) plugin for [Capsule](https://projectcapsule.dev/) — the Kubernetes multi-tenancy operator.

The plugin brings first-class multi-tenancy awareness to the Headlamp UI, including tenant-scoped navigation, rich tenant metadata, quota visualization, and visibility into what resources are being replicated by Capsule.

## Features

- **Tenant Switcher** — Multi-select tenant chooser in the app bar that scopes the entire UI to the selected tenants' namespaces.
- **Tenant Views** — Full list and detail pages for Tenants, including owners, state, namespace lists, and rich metadata (icon, description, links, banner) via annotations.
- **Capsule Overview** — Flux-style health header, controller replica cards,
  four aligned summary cards, actionable attention items, Tenant namespace
  readiness, quota capacity, installation context, grouped resource shortcuts
  and Capsule Events. Requests settle independently with bounded deadlines,
  manual refresh and automatic refresh 30 seconds after completion. Optional
  APIs and permission failures remain explicit. Managed-object counts use
  controller-reported inventory rather than fetching every replicated object.
  The overview route and sidebar use the globally unique `capsule-overview` ID,
  so Flux and Capsule navigation can coexist.
- **Custom Quotas** — Dedicated list and detail views for both `CustomQuota` and `GlobalCustomQuota`, with usage pies, claims breakdown, and source definitions.
- **Global Resource Quotas** — Dedicated cluster-wide quota list with per-resource capacity health, plus aggregate and per-namespace consumption details in an animated relationship graph.
- **Native CRD Integration** — Opening supported Capsule objects from Headlamp's Custom Resources navigation uses the same rich plugin overviews and details, with canonical CR instance URLs rather than parallel pages.
- **Object Side Tabs** — Resource and Namespace links in Capsule tables open details alongside the current page. Capsule objects retain their rich detail views, while the table's filters and URL stay in place. Modified clicks retain the canonical object URL.
- **Contextual Documentation** — Tenant, quota, ResourcePool, and replication detail headers include a documentation action directly beside Edit.
- **Tenant Resources** — Powerful support for `TenantResource` and `GlobalTenantResource`:
  - Animated replication diagrams linking each TR/GTR to its managed objects
  - Grouped tables of managed objects
  - "Defined Resources" view (supports legacy + modern `namespacedItems` / `rawItems` / `generators`)
  - Click-through, theme-aware Server-Side Apply (SSA) ownership diffs
  - One-click force reconcile action
- **Readiness Visualization** — Consistent use of colored status indicators and small pie charts for readiness of namespaces, quotas, and managed objects.
- **Scoped Filtering** — Tenant selection scopes inventories; opening a table object's side tab preserves the current Namespace filters.

## Installation

### Plugin Manager (Recommended - In-Cluster)

Enable the pluginmanager along with the release of headlamp and add the capsule-plugin as entry:

```yaml
pluginsManager:
  enabled: true
  configContent: |
    plugins:
      - name: capsule
        source: https://artifacthub.io/packages/headlamp/headlamp-capsule/capsule
        version: 0.1.0-beta1
    installOptions:
      parallel: true
      maxConcurrent: 2
```

### Using a Release (Recommended - Client)

1. Download the latest `capsule-plugin-*.tar.gz` from the [Releases](https://github.com/projectcapsule/headlamp-plugin/releases) page.
2. Open Headlamp.
3. Go to **Settings → Plugins → Load plugin from file** and select the downloaded archive.
4. The **Capsule** section will appear in the sidebar.

### Development environment

See the [Development](#development) section below for the in-cluster workflow.

For the existing Headlamp deployment with plugin watching enabled, build and
overwrite Capsule in every ready replica with:

```sh
HEADLAMP_CONTEXT=admin@cluster-a npm run dev:cluster -- --once
```

The context is mandatory. Override `HEADLAMP_NAMESPACE`, `HEADLAMP_DEPLOYMENT`,
`HEADLAMP_CONTAINER` or `HEADLAMP_PLUGINS_DIR` as needed. The script uses this
repository's Vite configuration, verifies each copied file before publishing it,
and targets `/build/plugins/capsule`. Without `--once` it watches and resyncs
changed source and replacement pods. Injection is ephemeral across pod rollouts;
package the plugin in an image for a persistent deployment.

### Documentation URL

Documentation actions use `https://projectcapsule.dev` by default. To use a
mirror or another documentation host, open **Settings → Plugins → capsule**, set
**Documentation base URL**, and save. The resource-specific `/docs/...` path and
anchor are appended to the configured base URL.

The same plugin settings page includes **Shareable section links**. These
fragment-link buttons are enabled by default in the web app and disabled by
default in Headlamp Desktop, where URL hashes are used for routing. The switch
can explicitly override either default.

## Capsule Metadata Annotations

You can enrich how Capsule resources appear in the plugin with `info.projectcapsule.dev`
annotations. Tags work on every supported Capsule resource. Icon and description catalog
metadata, links, and banners work for `Tenant`.

| Annotation                            | Applies to                      | Purpose                                      | Example Value                                                                   |
| ------------------------------------- | ------------------------------- | -------------------------------------------- | ------------------------------------------------------------------------------- |
| `info.projectcapsule.dev/icon`        | Tenant                          | Avatar/icon shown in plugin catalog surfaces | `mdi:shield-key-outline`                                                        |
| `info.projectcapsule.dev/description` | Tenant                          | Short description shown in lists and chooser | `Temporary production diagnostics`                                              |
| `info.projectcapsule.dev/tags`        | All supported Capsule resources | Comma-separated, clickable inventory tags    | `production, security, elevated-access`                                         |
| `info.projectcapsule.dev/links`       | Tenant                          | JSON links with per-link icons               | `'[{"title":"Dashboard","url":"https://...","icon":"fa-solid fa-chart-line"}]'` |
| `info.projectcapsule.dev/banner`      | Tenant                          | Banner image at the top of the tenant detail | `https://example.com/tenant-banner.jpg`                                         |

**Example:**

```yaml
apiVersion: capsule.clastix.io/v1beta2
kind: Tenant
metadata:
  name: payments
  annotations:
    info.projectcapsule.dev/icon: https://example.com/payments-icon.png
    info.projectcapsule.dev/description: Production tenant for the payments team
    info.projectcapsule.dev/tags: production, payments, customer-facing
    info.projectcapsule.dev/links: '[{"title":"Grafana","url":"https://grafana.example.com/d/payments","icon":"fa-solid fa-chart-line"},{"title":"Runbook","url":"https://wiki.example.com/payments-runbook","icon":"fa-regular fa-file-lines"}]'
    info.projectcapsule.dev/banner: https://example.com/payments-banner.jpg
spec:
  owners:
    - kind: Group
      name: payments-team
```

Tenant catalog annotations are used in the tenant chooser, tenant lists, tenant details, and the
Capsule overview. Tags are trimmed, empty entries are ignored, and duplicate entries are shown
once. Every tag is a link: selecting one opens a right-side Headlamp tab containing all visible
Capsule resources with the exact same tag. Results are permission-aware, so an unavailable API
does not hide matches returned by other readable Capsule APIs.
When `info.projectcapsule.dev/icon` is absent, Tenant surfaces use the official
[CNCF Capsule color icon](https://github.com/cncf/artwork/tree/main/projects/capsule/icon/color)
instead of generated initials.
When one or more specific Tenants are selected, Headlamp also shows a secondary
context-tab row below the app bar. Each selected Tenant gets a tab (including
its configured icon), and the active tab exposes that Tenant's quick links. The
row is hidden when **No Tenant Filter** is selected. This empty selection clears
the global Namespace filter, so non-Tenant namespaces may also be visible; it
does not mean “all Tenants.”

> **Note:** The `links` annotation must be a valid JSON array of objects
> containing at least `title` and `url`. Every object may define its own `icon`
> as Font Awesome CSS classes (`fa-solid fa-chart-line`, `fas fa-chart-line`,
> `far fa-file`, or `fab fa-github`), an Iconify name such as
> `fa6-solid:chart-line`/`mdi:grafana`, or an HTTP(S)/relative image URL. The
> Tenant-level `info.projectcapsule.dev/icon` annotation accepts the same forms.
> Set `favicon: true` (or `icon: "favicon"`) to derive
> `<link-origin>/favicon.ico`, or provide an explicit favicon URL as the
> `favicon` value. The icon appears with that link in Tenant lists, details, and
> the selected Tenant context bar.

### Resource Permits addon

ResourcePermit requests, templates, review, lifecycle actions, and notifications
are provided by the standalone `resource-permits/headlamp` plugin under the
top-level **Permits** menu. Install that plugin alongside Capsule when using the
Resource Permits addon (`addons.projectcapsule.dev/v1beta2`).

## TenantResources & GlobalTenantResources

The plugin provides rich support for Capsule's replication resources:

- Visual breakdown of what each `TenantResource` / `GlobalTenantResource` is configured to replicate.
- Animated flow from each replication resource to its live managed objects.
- Namespace and resource-type selectors filter the diagram and inventory together.
  Selections are shareable through `?managedNamespace=<namespace>&managedKind=<kind>`.
- Inline SSA ownership diff when a managed object is selected in the flow or inventory.
- Live view of the actual objects that have been applied (with SSA ownership information).
- Ability to trigger reconciliation directly from the UI.
- Support for both the modern `resources` array format and older flat resource definitions.

## Development

### In-cluster development (recommended)

The repository includes a repeatable environment that deploys Headlamp and the
locally built plugin into Kubernetes. It is optimized for kind and uses the
current kube context by default.

If the Capsule playground has already installed Headlamp through Flux, reload
the local bundle into that installation directly:

```bash
make headlamp-playground-reload
make headlamp-playground-status
```

This suspends only the Headlamp HelmRelease, injects the bundle into its shared
plugin volume, and restarts only the Headlamp container. Return ownership to
Flux afterward with `make headlamp-playground-resume`. See
[`deploy/headlamp/README.md`](deploy/headlamp/README.md) for lifecycle details
and overrides.

Prerequisites:

- Node.js 22 or 24 (pinned by `.nvmrc`/`.node-version`) and npm 11+
- Docker, kubectl, Helm, and kind
- A Kubernetes cluster with Capsule CRDs installed
- At least one `Tenant` that your user can list

### Getting Started

```bash
git clone https://github.com/projectcapsule/headlamp-plugin.git
cd headlamp-plugin
npm install
```

Deploy or update Headlamp and the plugin:

```bash
make headlamp-deploy
```

Keep the port-forward running, then open <http://127.0.0.1:8081>:

```bash
make headlamp-port-forward
```

Generate a temporary token in another terminal and use it on Headlamp's login
screen:

```bash
make headlamp-token
```

For the normal edit/build/reload loop, change files under `src/` and run:

```bash
make headlamp-sync
```

Headlamp remains in-cluster while the rebuilt bundle is copied into its watched
plugin directory. See [`deploy/headlamp/README.md`](deploy/headlamp/README.md)
for configuration overrides, diagnostics, remote-cluster usage, and the local
development RBAC warning.

### Standalone plugin server

`npm start` still starts the plugin development server on port `4466`. Use this
when running Headlamp Desktop or Headlamp from source and load the plugin from
`http://localhost:4466`.

### Build & Package

```bash
npm run build
npm run package
```

The production build uses the repository's `vite.config.mjs`, which retains
Headlamp's shared-library setup while making the RJSF JSON Schema renderer's
MUI and lodash-es submodule imports compatible with Headlamp's shared runtime.

This produces a `.tar.gz` file in the root that can be loaded via **Settings → Plugins → Load plugin from file**.

### Testing

```bash
npm test
```

### Other useful commands

| Command             | Description                          |
| ------------------- | ------------------------------------ |
| `npm run build`     | Production build                     |
| `npm run lint`      | Lint the project                     |
| `npm run lint-fix`  | Auto-fix lint issues                 |
| `npm run tsc`       | Type check                           |
| `npm run storybook` | Run Storybook (if stories are added) |

## Related Projects

- [Capsule](https://github.com/projectcapsule/capsule) — The Kubernetes multi-tenancy operator
- [Headlamp](https://github.com/kubernetes-sigs/headlamp) — An extensible Kubernetes UI

## Contributing

Contributions are welcome! Please open an issue or pull request on [GitHub](https://github.com/projectcapsule/headlamp-plugin).

When contributing, please:

- Run `npm run lint` and `npm run build` before submitting
- Add or update tests for new helper functions or complex logic
- Keep the modular structure (components are grouped under `tenants/`, `quotas/`, `tenant-resources/`, etc.)

## License

Apache-2.0

---

Made with ❤️ for the Capsule and Headlamp communities.
