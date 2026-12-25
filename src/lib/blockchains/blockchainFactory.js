import { blockchains } from "../../config/config.js";

import BitShares from "./BitShares"
import TUSC from "./TUSC"
import { pinia } from "../../stores/index.js";
import { useSettingsStore } from "../../stores/settingsStore.js";
import { useAccountStore } from "../../stores/accountStore.js";
import Bitcoin from "./Bitcoin";

/*
import Steem from "./Steem"
import WhaleShares from "./WhaleShares";
import EOSmainnet from "./EOSmainnet";
import TLOS from "./TLOS";
import Binance from "./Binance";
*/

let storedChain;
let lastChain;
let storedNode;

function getSelectedNode(chain) {
    try {
        const selected = useSettingsStore(pinia).getNode;
        return selected ? selected[chain] : null;
    } catch (error) {
        return null;
    }
}

export default function getBlockchainAPI(chain = null, node = null) {
    if (chain == null) {
        chain = useAccountStore(pinia).getChain;
    }

    if (node == null) {
        node = getSelectedNode(chain);
    }

    if (!lastChain) {
        lastChain = chain;
    } else if (lastChain && lastChain !== chain) {
        console.log("Switching blockchain!")
        storedChain = undefined;
        lastChain = chain;
        storedNode = undefined;
    }

    let config;
    try {
      config = blockchains[chain];
    } catch (error) {
      console.log(error);
      return;
    }

    if (storedChain && node && storedNode && node !== storedNode) {
        // The user selected a different node for this chain
        console.log(`Node changed: ${storedNode} -> ${node}`);
        try {
            if (storedChain.disconnect) storedChain.disconnect();
        } catch (error) {
            console.log(error);
        }
        storedChain = undefined;
    }

    if (!storedChain) {
        try {
            if (chain == "BTS" || chain == "BTS_TEST") {
                storedChain = new BitShares(config, node);
            } else if (chain == "TUSC") {
                storedChain = new TUSC(config, node);
            } else if (chain == "BTC" || chain == "BTC_TEST") {
                storedChain = new Bitcoin(config, node);
            }
            /*
                else if (chain == "STEEM" || chain == "STM") {
                   storedChain = new Steem(config, node);
                } else if (chain == "WLS") {
                   storedChain = new WhaleShares(config, node);
                } else if (chain == "EOS") {
                   storedChain = new EOSmainnet(config, node);
                } else if (chain == "TLOS") {
                   storedChain = new TLOS(config, node);
                } else if (chain == "BNB" || chain == "BNB_TEST") {
                   storedChain = new Binance(config, node);
                }
            */
            storedNode = node;
        } catch (error) {
            console.log(error);
            return;
        }
    }

    return storedChain;
}

/**
 * Tear down the cached chain instance (e.g. on logout or app shutdown).
 */
export function disconnect() {
    if (storedChain && storedChain.disconnect) {
        try {
            storedChain.disconnect();
        } catch (error) {
            console.log(error);
        }
    }
    storedChain = undefined;
    lastChain = undefined;
    storedNode = undefined;
}
