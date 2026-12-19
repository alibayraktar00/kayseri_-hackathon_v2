// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {OradakiAdam} from "../src/OradakiAdam.sol";

/// @notice OradakiAdam'i deploy eder. Butun degerler contracts/.env'den okunur
///         (forge, proje kokundeki .env'i otomatik yukler). Ozel anahtar komut satirina yazilmaz.
///
///   forge script script/Deploy.s.sol --rpc-url monad_testnet --broadcast
contract Deploy is Script {
    function run() external returns (OradakiAdam oa) {
        uint256 deployerPk = vm.envUint("DEPLOYER_PK");
        address usdc = vm.envAddress("USDC_ADDRESS");
        address verifier = vm.envAddress("VERIFIER_ADDRESS");
        address treasury = vm.envAddress("TREASURY_ADDRESS");
        uint256 stake = vm.envUint("WITNESS_STAKE");

        // Yanlis aga ya da yanlis token'a deploy etmeyi erken yakala
        require(block.chainid == 10143, "Monad testnet degil (chain id 10143 bekleniyor)");
        require(usdc.code.length > 0, "USDC_ADDRESS'te kontrat yok");
        require(stake <= type(uint96).max, "WITNESS_STAKE cok buyuk");

        vm.startBroadcast(deployerPk);
        oa = new OradakiAdam(usdc, verifier, treasury, uint96(stake));
        vm.stopBroadcast();

        console2.log("OradakiAdam :", address(oa));
        console2.log("owner       :", vm.addr(deployerPk));
        console2.log("usdc        :", usdc);
        console2.log("verifier    :", verifier);
        console2.log("treasury    :", treasury);
        console2.log("stake       :", stake);
        console2.log("block       :", block.number);
    }
}
