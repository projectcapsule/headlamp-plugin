#!/usr/bin/env sh
# An isolated, disposable Capsule 0.16 + Headlamp environment.
set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
REPO_ROOT=$(CDPATH= cd -- "$SCRIPT_DIR/.." && pwd)
KIND_BIN=${KIND_BIN:-kind}
KIND_CLUSTER=${KIND_CLUSTER:-capsule-headlamp-016}
KUBE_CONTEXT="kind-$KIND_CLUSTER"
KUBECONFIG=${DEMO_KUBECONFIG:-/tmp/$KIND_CLUSTER.kubeconfig}
KIND_NODE_IMAGE=${KIND_NODE_IMAGE:-kindest/node:v1.37.0}
CAPSULE_VERSION=0.16.0
export KUBECONFIG KUBE_CONTEXT KIND_CLUSTER

for tool in "$KIND_BIN" kubectl helm docker rg shasum node; do
  command -v "$tool" >/dev/null 2>&1 || { printf 'Required command not found: %s\n' "$tool" >&2; exit 1; }
done

if ! "$KIND_BIN" get clusters | rg -x -- "$KIND_CLUSTER" >/dev/null; then
  "$KIND_BIN" create cluster --name "$KIND_CLUSTER" --image "$KIND_NODE_IMAGE" \
    --kubeconfig "$KUBECONFIG" --wait 120s
else
  "$KIND_BIN" export kubeconfig --name "$KIND_CLUSTER" --kubeconfig "$KUBECONFIG"
fi

# Use the released chart/image. Reset old overrides when updating an existing demo.
# Only TLS without cert-manager and the demo's administrator identities differ from defaults.
helm upgrade --install capsule "https://projectcapsule.github.io/charts/capsule-$CAPSULE_VERSION.tgz" \
  --kube-context "$KUBE_CONTEXT" --namespace capsule-system --create-namespace \
  --reset-values \
  --set certManager.generateCertificates=false \
  --set tls.enableController=true \
  --set-json 'manager.options.administrators=[{"kind":"User","name":"kubernetes-admin"},{"kind":"User","name":"system:serviceaccount:capsule-system:capsule-headlamp"}]' \
  --wait --timeout 5m
kubectl --context "$KUBE_CONTEXT" --namespace capsule-system rollout status deployment/capsule-controller-manager --timeout=120s
kubectl --context "$KUBE_CONTEXT" --namespace capsule-system rollout status deployment/capsule-replications-controller-manager --timeout=120s

kubectl --context "$KUBE_CONTEXT" apply --filename "$REPO_ROOT/deploy/headlamp/demo/tenant.yaml"
kubectl --context "$KUBE_CONTEXT" wait --for=condition=Ready \
  tenant/capsule-demo-tenant-with-a-long-name-for-manager-inspection --timeout=120s
kubectl --context "$KUBE_CONTEXT" apply --filename "$REPO_ROOT/deploy/headlamp/demo/replications.yaml"
node "$REPO_ROOT/deploy/headlamp/demo/large-replications.mjs" | kubectl --context "$KUBE_CONTEXT" apply --filename -
# Exercise both namespaced and global watch triggers once after subscriptions start.
kubectl --context "$KUBE_CONTEXT" --namespace capsule-demo-source wait \
  --for=condition=Ready tenantresource/demo-healthy --timeout=120s
kubectl --context "$KUBE_CONTEXT" --namespace capsule-demo-source patch configmap demo-watch-source \
  --type=merge --patch "{\"data\":{\"revision\":\"$(date -u +%Y-%m-%dT%H:%M:%SZ)\"}}"

"$SCRIPT_DIR/headlamp-dev.sh" deploy
printf '\nDemo ready. Use this kubeconfig for follow-up commands:\n  export KUBECONFIG=%s\n' "$KUBECONFIG"
printf '  KUBE_CONTEXT=%s make headlamp-port-forward\n' "$KUBE_CONTEXT"
printf '  KUBE_CONTEXT=%s make headlamp-token\n' "$KUBE_CONTEXT"
