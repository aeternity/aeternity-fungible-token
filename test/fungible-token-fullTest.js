/*
 * ISC License (ISC)
 * Copyright (c) 2018 aeternity developers
 *
 *  Permission to use, copy, modify, and/or distribute this software for any
 *  purpose with or without fee is hereby granted, provided that the above
 *  copyright notice and this permission notice appear in all copies.
 *
 *  THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
 *  REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY
 *  AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
 *  INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM
 *  LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR
 *  OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR
 *  PERFORMANCE OF THIS SOFTWARE.
 */
const {assert} = require('chai');
const {utils, wallets} = require('@aeternity/aeproject');

const FUNGIBLE_TOKEN_FULL_SOURCE = './contracts/fungible-token-full.aes';

describe('Fungible Token Full Contract', () => {
  let contract, aeSdk, contractContent, contractFilesystem;

  before(async () => {
    aeSdk = await utils.getSdk();

    try {
      // a filesystem object must be passed to the compiler if the contract uses custom includes
      contractFilesystem = utils.getFilesystem(
        FUNGIBLE_TOKEN_FULL_SOURCE,
      );
      // get content of contract
      contractContent = utils.getContractContent(
        FUNGIBLE_TOKEN_FULL_SOURCE,
      );
    } catch (err) {
      console.error(err);
      assert.fail('Could not initialize contract instance');
    }
  });

  const getNewContractInstance = () => aeSdk.getContractInstance({
    source: contractContent,
    fileSystem: contractFilesystem,
  });

  beforeEach(async () => {
    // initialize the contract instance
    contract = await aeSdk.getContractInstance({
      source: contractContent,
      fileSystem: contractFilesystem,
    });
    const init = await contract.deploy(['AE Test Token', 0, 'AETT', undefined]);
    assert.equal(init.result.returnType, 'ok', 'Contract was not deployed.');

    // create a snapshot of the blockchain state
    await utils.createSnapshot(aeSdk);
  });

  // after each test roll back to initial state
  afterEach(async () => {
    await utils.rollbackSnapshot(aeSdk);
  });

  it('Fungible Token Contract: Return Extensions', async () => {
    const aex9Extensions = await contract.methods.aex9_extensions();
    assert.deepEqual(
      aex9Extensions.decodedResult,
      ['allowances', 'mintable', 'burnable', 'swappable'],
      'Contract extensions did not match.',
    );
  });

  it('Deploying Fungible Token Contract: Meta Information', async () => {
    let deployTestContract = await getNewContractInstance();

    const deploy = await deployTestContract.deploy([
      'AE Test Token',
      0,
      'AETT',
      undefined,
    ]);
    assert.equal(deploy.result.returnType, 'ok', 'Contract was not deployed.');
    const metaInfo = await deployTestContract.methods.meta_info();
    assert.deepEqual(
      metaInfo.decodedResult,
      {
        name: 'AE Test Token',
        symbol: 'AETT',
        decimals: 0n,
      },
      'Meta info does not match.',
    );

    deployTestContract = await getNewContractInstance();
    const deployDecimals = await deployTestContract.deploy([
      'AE Test Token',
      10,
      'AETT',
      undefined,
    ]);
    assert.equal(
      deployDecimals.result.returnType,
      'ok',
      'Contract was not deployed.',
    );
    const metaInfoDecimals = await deployTestContract.methods.meta_info();
    assert.deepEqual(
      metaInfoDecimals.decodedResult,
      {
        name: 'AE Test Token',
        symbol: 'AETT',
        decimals: 10n,
      },
      'Meta info does not match.',
    );

    deployTestContract = await getNewContractInstance();
    const deployFail = await deployTestContract
      .deploy(['AE Test Token', -10, 'AETT', undefined])
      .catch((e) => e);
    assert.include(deployFail.message, 'NON_NEGATIVE_VALUE_REQUIRED');
  });

  it('Fungible Token Contract: Mint Tokens', async () => {
    const mint = await contract.methods.mint(wallets[0].publicKey, 10);
    assert.equal(mint.decodedEvents[0].name, 'Mint');
    assert.equal(mint.decodedEvents[0].args[0], wallets[0].publicKey);
    assert.equal(mint.decodedEvents[0].args[1], 10);
    assert.equal(mint.result.returnType, 'ok');

    const totalSupply = await contract.methods.total_supply();
    assert.deepEqual(totalSupply.decodedResult, 10n);

    const balance = await contract.methods.balance(wallets[0].publicKey);
    assert.equal(balance.decodedResult, 10n);

    const mintFailAmount = await contract.methods
      .mint(wallets[0].publicKey, -10)
      .catch((e) => e);
    assert.include(mintFailAmount.message, 'NON_NEGATIVE_VALUE_REQUIRED');

    const mintFailOwner = await contract.methods
      .mint(wallets[1].publicKey, 10, {
        onAccount: utils.getDefaultAccounts()[1],
      })
      .catch((e) => e);
    assert.include(mintFailOwner.message, 'ONLY_OWNER_CALL_ALLOWED');
  });

  it('Fungible Token Contract: Burn Tokens', async () => {
    await contract.methods.mint(wallets[0].publicKey, 10);

    const burn = await contract.methods.burn(5);
    assert.equal(burn.decodedEvents[0].name, 'Burn');
    assert.equal(burn.decodedEvents[0].args[0], wallets[0].publicKey);
    assert.equal(burn.decodedEvents[0].args[1], 5);
    assert.equal(burn.result.returnType, 'ok');

    const totalSupply = await contract.methods.total_supply();
    assert.deepEqual(totalSupply.decodedResult, 5n);
    const balance = await contract.methods.balance(wallets[0].publicKey);
    assert.equal(balance.decodedResult, 5n);

    const burnFailAmount = await contract.methods.burn(-10).catch((e) => e);
    assert.include(burnFailAmount.message, 'NON_NEGATIVE_VALUE_REQUIRED');
  });

  it('Fungible Token Contract: Create Allowance', async () => {
    const create_allowance = await contract.methods.create_allowance(
      wallets[1].publicKey,
      10,
    );
    assert.equal(create_allowance.decodedEvents[0].name, 'Allowance');
    assert.equal(create_allowance.decodedEvents[0].args[0], wallets[0].publicKey);
    assert.equal(create_allowance.decodedEvents[0].args[1], wallets[1].publicKey);
    assert.equal(create_allowance.decodedEvents[0].args[2], 10);
    assert.equal(create_allowance.result.returnType, 'ok');

    const allowanceFailAmount = await contract.methods
      .create_allowance(wallets[1].publicKey, -10)
      .catch((e) => e);
    assert.include(allowanceFailAmount.message, 'NON_NEGATIVE_VALUE_REQUIRED');
  });

  it('Fungible Token Contract: Get Allowance', async () => {
    await contract.methods.create_allowance(wallets[1].publicKey, 10);

    const get_allowance = await contract.methods.allowance({
      from_account: wallets[0].publicKey,
      for_account: wallets[1].publicKey,
    });
    assert.equal(get_allowance.decodedResult, 10);

    const allowance_for_caller = await contract.methods.allowance_for_caller(
      wallets[0].publicKey,
      {
        onAccount: utils.getDefaultAccounts()[1],
      },
    );
    assert.equal(allowance_for_caller.decodedResult, 10);

    const allowances = await contract.methods.allowances();
    assert.deepEqual(allowances.decodedResult, new Map([
      [
        {
          from_account: wallets[0].publicKey,
          for_account: wallets[1].publicKey,
        },
        10n,
      ],
    ]));
  });

  it('Fungible Token Contract: Increase Allowance', async () => {
    await contract.methods.create_allowance(wallets[1].publicKey, 10);

    await contract.methods
      .change_allowance(wallets[1].publicKey, 10)
      .catch((e) => e);

    const get_allowance_after = await contract.methods.allowance({
      from_account: wallets[0].publicKey,
      for_account: wallets[1].publicKey,
    });
    assert.equal(get_allowance_after.decodedResult, 20);
  });

  it('Fungible Token Contract: Decrease Allowance', async () => {
    await contract.methods.create_allowance(wallets[1].publicKey, 10);

    await contract.methods.change_allowance(wallets[1].publicKey, -5);

    const get_allowance_after = await contract.methods.allowance({
      from_account: wallets[0].publicKey,
      for_account: wallets[1].publicKey,
    });
    assert.equal(get_allowance_after.decodedResult, 5);
  });

  it('Fungible Token Contract: Transfer Allowance', async () => {
    await contract.methods.mint(wallets[0].publicKey, 10);
    await contract.methods.create_allowance(wallets[1].publicKey, 10);

    await contract.methods.transfer_allowance(
      wallets[0].publicKey,
      wallets[1].publicKey,
      5,
      {
        onAccount: utils.getDefaultAccounts()[1],
      },
    );
    const get_allowance_after = await contract.methods.allowance({
      from_account: wallets[0].publicKey,
      for_account: wallets[1].publicKey,
    });
    assert.equal(get_allowance_after.decodedResult, 5);

    const balances = await contract.methods.balances();
    assert.deepEqual(balances.decodedResult, new Map([
      [wallets[0].publicKey, 5n],
      [wallets[1].publicKey, 5n],
    ]));
  });

  it('Fungible Token Contract: Transfer Allowance (should fail)', async () => {
    const allowanceFailBalance = await contract.methods
      .transfer_allowance(wallets[0].publicKey, wallets[1].publicKey, 15)
      .catch((e) => e);
    assert.include(
      allowanceFailBalance.message,
      'BALANCE_ACCOUNT_NOT_EXISTENT',
    );

    await contract.methods.mint(wallets[0].publicKey, 15);
    const allowanceFailExistence = await contract.methods
      .transfer_allowance(wallets[0].publicKey, wallets[1].publicKey, 15)
      .catch((e) => e);
    assert.include(allowanceFailExistence.message, 'ALLOWANCE_NOT_EXISTENT');

    await contract.methods.create_allowance(wallets[0].publicKey, 10);

    const allowanceFailAmount = await contract.methods
      .transfer_allowance(wallets[0].publicKey, wallets[1].publicKey, 15)
      .catch((e) => e);
    assert.include(allowanceFailAmount.message, 'NON_NEGATIVE_VALUE_REQUIRED');

    const get_allowance_after = await contract.methods.allowance({
      from_account: wallets[0].publicKey,
      for_account: wallets[0].publicKey,
    });
    assert.equal(get_allowance_after.decodedResult, 10);
  });

  it('Fungible Token Contract: Decrease Allowance below zero (should fail)', async () => {
    await contract.methods.create_allowance(wallets[1].publicKey, 10);

    const change_allowance = await contract.methods
      .change_allowance(wallets[1].publicKey, -11)
      .catch((e) => e);
    assert.include(change_allowance.message, 'NON_NEGATIVE_VALUE_REQUIRED');

    const get_allowance_after = await contract.methods.allowance({
      from_account: wallets[0].publicKey,
      for_account: wallets[1].publicKey,
    });
    assert.equal(get_allowance_after.decodedResult, 10);
  });

  it('Fungible Token Contract: Reset Allowance', async () => {
    await contract.methods.create_allowance(wallets[1].publicKey, 10);

    await contract.methods
      .reset_allowance(wallets[1].publicKey)
      .catch((e) => e);

    const get_allowance_after = await contract.methods.allowance({
      from_account: wallets[0].publicKey,
      for_account: wallets[1].publicKey,
    });
    assert.equal(get_allowance_after.decodedResult, 0);
  });

  it('Fungible Token Contract: Swap', async () => {
    await contract.methods.mint(wallets[0].publicKey, 10);

    const total_supply = await contract.methods.total_supply();
    assert.equal(total_supply.decodedResult, 10);

    const swap = await contract.methods.swap();
    assert.equal(swap.decodedEvents[0].name, 'Swap');
    assert.equal(swap.decodedEvents[0].args[0], wallets[0].publicKey);
    assert.equal(swap.decodedEvents[0].args[1], 10);

    const check_swap = await contract.methods.check_swap(wallets[0].publicKey);
    assert.equal(check_swap.decodedResult, 10);
    const balance = await contract.methods.balance(wallets[0].publicKey);
    assert.equal(balance.decodedResult, 0);

    const total_supply_after = await contract.methods.total_supply();
    assert.equal(total_supply_after.decodedResult, 0);

    const swapped = await contract.methods.swapped();
    assert.deepEqual(swapped.decodedResult, new Map([[wallets[0n].publicKey, 10n]]));
  });

  it('Fungible Token Contract: Quickcheck Discovery 2: 0 Allowance X Transfer', async () => {
    const total_supply = await contract.methods.total_supply();
    assert.equal(total_supply.decodedResult, 0);

    const create_allowance = await contract.methods.create_allowance(
      wallets[0].publicKey,
      0,
    );
    assert.equal(create_allowance.result.returnType, 'ok');

    // This would then return the error NON_NEGATIVE_VALUE_REQUIRED which didn't make sense in the case
    const transfer_allowance = await contract.methods
      .transfer_allowance(wallets[0].publicKey, wallets[0].publicKey, 10)
      .catch((e) => e);
    assert.include(transfer_allowance.message, 'BALANCE_ACCOUNT_NOT_EXISTENT');
  });
});
