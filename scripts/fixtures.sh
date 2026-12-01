#!/usr/bin/env bash
# Creates demo transactions on a LOCAL Anvil node and prints their hashes.
# Usage: scripts/fixtures.sh success|revert|pending|mine|unknown
#
# Uses Anvil's unlocked development accounts (--unlocked): no private key is
# needed or stored here. Never use these accounts outside the local node.
set -euo pipefail

RPC="${ANVIL_RPC_URL:-http://127.0.0.1:8545}"
FROM=0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266   # Anvil account (0)
TO=0x70997970C51812dc3A010C7d01b50e0d17dc79C8     # Anvil account (1)

# Init code of a tiny contract whose code is PUSH1 0 PUSH1 0 REVERT:
# any call to it reverts, which gives us an included-but-failed transaction.
REVERTER_INITCODE=0x600580600b6000396000f360006000fd

send() { cast send --async --unlocked --from "$FROM" --rpc-url "$RPC" "$@"; }

if ! command -v cast > /dev/null; then
  echo "cast not found. Add Foundry to PATH: export PATH=\"\$PATH:/c/Users/$USERNAME/.foundry/bin\"" >&2
  exit 1
fi

if [ "$(cast chain-id --rpc-url "$RPC" 2>/dev/null)" != "31337" ]; then
  echo "No Anvil node on $RPC (chain 31337). Start it with: anvil --chain-id 31337" >&2
  exit 1
fi

case "${1:-}" in
  success)
    # Legacy transaction at exactly 2 gwei: 21 000 gas x 2 gwei = 0.000042 ETH.
    send --legacy --gas-price 2gwei "$TO" --value 0.01ether
    ;;
  revert)
    deploy=$(send --create "$REVERTER_INITCODE")
    reverter=$(cast receipt --rpc-url "$RPC" "$deploy" contractAddress)
    # Fixed gas limit so cast does not stop at gas estimation (which would see the revert).
    send --gas-limit 100000 "$reverter"
    ;;
  pending)
    cast rpc --rpc-url "$RPC" evm_setAutomine false > /dev/null
    send "$TO" --value 1wei
    echo "Automine is OFF: this transaction stays pending. Run: scripts/fixtures.sh mine" >&2
    ;;
  mine)
    cast rpc --rpc-url "$RPC" evm_mine > /dev/null
    cast rpc --rpc-url "$RPC" evm_setAutomine true > /dev/null
    echo "Mined one block and turned automine back ON." >&2
    ;;
  unknown)
    # Well-formed hash that no transaction on this node has.
    cast keccak "this transaction was never sent"
    ;;
  *)
    echo "Usage: $0 success|revert|pending|mine|unknown" >&2
    exit 1
    ;;
esac
