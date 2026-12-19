// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {OradakiAdam} from "../src/OradakiAdam.sol";
import {MockUSDC} from "../test/mocks/MockUSDC.sol";

/// @notice SADECE yerel gelistirme (anvil, chain id 31337). Testnet MON'u beklemeden
///         backend'i ve arayuzu gercek islemlerle denemek icin.
///         Anvil'in herkesce bilinen test hesaplarini kullanir; bunlar gizli degildir
///         ve gercek bir agda ASLA kullanilmaz.
///
///   anvil --block-time 1
///   forge script script/DeployLocal.s.sol --rpc-url http://127.0.0.1:8545 --broadcast
///
/// Hesap sirasi (anvil mnemonic indeksi):
///   0 deployer, 1 agent, 2 verifier, 3 treasury, 4 Hacer, 5 Husnu, 6 Murat
contract DeployLocal is Script {
    string constant ANVIL_MNEMONIC = "test test test test test test test test test test test junk";

    function run() external {
        require(block.chainid == 31337, "sadece anvil");

        uint256 deployerPk = vm.deriveKey(ANVIL_MNEMONIC, 0);
        address agent = vm.addr(vm.deriveKey(ANVIL_MNEMONIC, 1));
        address verifier = vm.addr(vm.deriveKey(ANVIL_MNEMONIC, 2));
        address treasury = vm.addr(vm.deriveKey(ANVIL_MNEMONIC, 3));

        vm.startBroadcast(deployerPk);
        MockUSDC usdc = new MockUSDC();
        OradakiAdam oa = new OradakiAdam(address(usdc), verifier, treasury, 500_000);
        usdc.mint(agent, 10_000_000); // 10 USDC
        for (uint32 i = 4; i <= 6; i++) {
            usdc.mint(vm.addr(vm.deriveKey(ANVIL_MNEMONIC, i)), 10_000_000);
        }
        vm.stopBroadcast();

        console2.log("CONTRACT_ADDRESS=", address(oa));
        console2.log("USDC_ADDRESS=", address(usdc));
        console2.log("AGENT    ", agent);
        console2.log("VERIFIER ", verifier);
        console2.log("TREASURY ", treasury);
    }
}
