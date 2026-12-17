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
DEMO_CACHE=${DEMO_CACHE:-/tmp/capsule-headlamp-016-artifacts}
CAPSULE_VERSION=0.16.0
CAPSULE_IMAGE=capsule-headlamp-demo-controller:$CAPSULE_VERSION
export KUBECONFIG KUBE_CONTEXT KIND_CLUSTER

for tool in "$KIND_BIN" kubectl helm docker curl tar rg shasum node; do
  command -v "$tool" >/dev/null 2>&1 || { printf 'Required command not found: %s\n' "$tool" >&2; exit 1; }
done

if ! "$KIND_BIN" get clusters | rg -x -- "$KIND_CLUSTER" >/dev/null; then
  "$KIND_BIN" create cluster --name "$KIND_CLUSTER" --image "$KIND_NODE_IMAGE" \
    --kubeconfig "$KUBECONFIG" --wait 120s
else
  "$KIND_BIN" export kubeconfig --name "$KIND_CLUSTER" --kubeconfig "$KUBECONFIG"
fi

mkdir -p "$DEMO_CACHE"
case "$(docker info --format '{{.Architecture}}')" in
  arm64|aarch64) arch=arm64 ;;
  amd64|x86_64) arch=amd64 ;;
  *) printf 'Unsupported Docker architecture\n' >&2; exit 1 ;;
esac

# Use the official release binary so this setup also works when GHCR is unavailable.
archive="capsule_${CAPSULE_VERSION}_linux_${arch}.tar.gz"
curl -fsSL "https://github.com/projectcapsule/capsule/releases/download/v$CAPSULE_VERSION/$archive" -o "$DEMO_CACHE/$archive"
curl -fsSL "https://github.com/projectcapsule/capsule/releases/download/v$CAPSULE_VERSION/checksums.txt" -o "$DEMO_CACHE/checksums.txt"
(cd "$DEMO_CACHE" && rg -- " $archive\$" checksums.txt | shasum -a 256 --check -)
tar -xzf "$DEMO_CACHE/$archive" -C "$DEMO_CACHE" "capsule-linux-$arch"
docker build --tag "$CAPSULE_IMAGE" --build-arg "TARGETARCH=$arch" \
  --file "$REPO_ROOT/deploy/headlamp/demo/Capsule.Dockerfile" "$DEMO_CACHE"
"$KIND_BIN" load docker-image --name "$KIND_CLUSTER" "$CAPSULE_IMAGE"

curl -fsSL "https://projectcapsule.github.io/charts/capsule-$CAPSULE_VERSION.tgz" -o "$DEMO_CACHE/capsule-$CAPSULE_VERSION.tgz"
helm upgrade --install capsule "$DEMO_CACHE/capsule-$CAPSULE_VERSION.tgz" \
  --kube-context "$KUBE_CONTEXT" --namespace capsule-system --create-namespace \
  --values "$REPO_ROOT/deploy/headlamp/demo/capsule-values.yaml" --wait --timeout 5m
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
