import getBlockchainAPI from "../lib/blockchains/blockchainFactory";

export default class operations {

    static async generate(data, account_id, chain) {
        const blockchain = getBlockchainAPI(chain);
        let operation = await blockchain.getOperation(data, account_id);
        return {
            type: operation.type,
            data: operation.data
        };
    }
}