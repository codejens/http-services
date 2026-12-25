#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SERVICES_DIR="$REPO_ROOT/services"

usage() {
  cat <<'EOF'
多 HTTP 服务部署脚本

用法:
  ./scripts/deploy.sh <service>   拉取更新，按需安装依赖并重载指定服务
  ./scripts/deploy.sh --changed   拉取更新，仅部署本次变更涉及的服务
  ./scripts/deploy.sh --all       拉取更新，部署所有包含 ecosystem.config.cjs 的服务
  ./scripts/deploy.sh --list      列出可部署的服务
  ./scripts/deploy.sh -h|--help   显示帮助
EOF
}

list_services() {
  local d name
  for d in "$SERVICES_DIR"/*/; do
    [ -d "$d" ] || continue
    [ -f "${d}ecosystem.config.cjs" ] || continue
    name="$(basename "$d")"
    echo "$name"
  done
}

install_deps_if_needed() {
  local svc="$1"
  local old_head="$2"
  local new_head="$3"
  local svc_dir="$SERVICES_DIR/$svc"

  if [ ! -f "$svc_dir/package.json" ]; then
    return 0
  fi

  local need_install=0
  if [ ! -d "$svc_dir/node_modules" ]; then
    need_install=1
  elif [ -n "$old_head" ] && [ "$old_head" != "$new_head" ]; then
    if git -C "$REPO_ROOT" diff --name-only "$old_head" "$new_head" -- "services/$svc/package.json" "services/$svc/package-lock.json" | grep -q .; then
      need_install=1
    fi
  fi

  if [ "$need_install" -eq 1 ]; then
    echo "[$svc] 检测到依赖变化或缺少 node_modules，正在安装依赖..."
    if [ -f "$svc_dir/package-lock.json" ]; then
      (cd "$svc_dir" && npm ci --omit=dev)
    else
      (cd "$svc_dir" && npm install --omit=dev)
    fi
  else
    echo "[$svc] 依赖未变化，跳过安装"
  fi
}

deploy_service() {
  local svc="$1"
  local old_head="$2"
  local new_head="$3"
  local svc_dir="$SERVICES_DIR/$svc"
  local eco_file="$svc_dir/ecosystem.config.cjs"

  if [ ! -d "$svc_dir" ]; then
    echo "错误: 服务目录不存在: services/$svc" >&2
    return 1
  fi
  if [ ! -f "$eco_file" ]; then
    echo "错误: 缺少 PM2 配置文件: services/$svc/ecosystem.config.cjs" >&2
    return 1
  fi

  echo "==> 部署服务: $svc"
  install_deps_if_needed "$svc" "$old_head" "$new_head"
  pm2 startOrReload "$eco_file" --update-env
  pm2 save
  echo "==> 完成: $svc"
}

if [ $# -lt 1 ]; then
  usage
  exit 1
fi

case "$1" in
  -h|--help)
    usage
    exit 0
    ;;
  --list)
    list_services
    exit 0
    ;;
esac

cd "$REPO_ROOT"

OLD_HEAD="$(git rev-parse HEAD)"
echo "==> 拉取最新代码 (当前: ${OLD_HEAD:0:7})..."
git pull --ff-only
NEW_HEAD="$(git rev-parse HEAD)"
echo "==> 当前版本: ${NEW_HEAD:0:7}"

case "$1" in
  --changed)
    if [ "$OLD_HEAD" = "$NEW_HEAD" ]; then
      echo "无新提交，无需部署。"
      exit 0
    fi
    CHANGED_SERVICES="$(
      git diff --name-only "$OLD_HEAD" "$NEW_HEAD" \
        | awk -F/ '$1 == "services" && $2 != "" { print $2 }' \
        | sort -u
    )"
    if [ -z "$CHANGED_SERVICES" ]; then
      echo "本次更新未涉及 services/ 下的服务，跳过重载。"
      exit 0
    fi
    deployed=0
    while IFS= read -r svc; do
      [ -n "$svc" ] || continue
      if [ -f "$SERVICES_DIR/$svc/ecosystem.config.cjs" ]; then
        deploy_service "$svc" "$OLD_HEAD" "$NEW_HEAD"
        deployed=1
      else
        echo "[$svc] 跳过（无 ecosystem.config.cjs）"
      fi
    done <<< "$CHANGED_SERVICES"
    if [ "$deployed" -eq 0 ]; then
      echo "变更目录中没有可部署的服务。"
    fi
    ;;
  --all)
    while IFS= read -r svc; do
      [ -n "$svc" ] || continue
      deploy_service "$svc" "$OLD_HEAD" "$NEW_HEAD"
    done < <(list_services)
    ;;
  -*)
    echo "未知选项: $1" >&2
    usage
    exit 1
    ;;
  *)
    for svc in "$@"; do
      deploy_service "$svc" "$OLD_HEAD" "$NEW_HEAD"
    done
    ;;
esac
