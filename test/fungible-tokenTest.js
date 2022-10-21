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

const FUNGIBLE_TOKEN_SOURCE = './contracts/fungible-token.aes';

describe('Fungible Token Contract', () => {
  let contract, aeSdk, contractContent, contractFilesystem;

  before(async () => {
    aeSdk = await utils.getSdk();

    try {
      // a filesystem object must be passed to the compiler if the contract uses custom includes
      contractFilesystem = utils.getFilesystem(FUNGIBLE_TOKEN_SOURCE);
      // get content of contract
      contractContent = utils.getContractContent(FUNGIBLE_TOKEN_SOURCE);
      // initialize the contract instance
      contract = await aeSdk.getContractInstance({
        source: contractContent,
        fileSystem: contractFilesystem,
      });

      const init = await contract.deploy([
        'AE Test Token',
        0,
        'AETT',
        undefined,
      ]);
      assert.equal(init.result.returnType, 'ok');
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
  });

  it('Deploy Basic Token', async () => {
    contract = await getNewContractInstance();
    const deploy = await contract.deploy([
      'AE Test Token',
      0,
      'AETT',
      undefined,
    ]);
    assert.equal(deploy.result.returnType, 'ok', 'Contract was not deployed.');
    const decodedEvents = contract.decodeEvents(deploy.result.log)
    assert.equal(decodedEvents.length, 0);

  });

  it('Deploy Basic Token: With initial balance', async () => {
    contract = await getNewContractInstance();
    const deployFail = await contract
      .deploy(['AE Test Token', 0, 'AETT', -15])
      .catch((e) => e);
    assert.include(deployFail.message, 'NON_NEGATIVE_VALUE_REQUIRED');

    const deploy = await contract.methods.init('AE Test Token', 0, 'AETT', 15);
    assert.equal(deploy.result.returnType, 'ok', 'Contract was not deployed.');

    const decodedEvents = contract.decodeEvents(deploy.result.log)
    assert.equal(decodedEvents[0].name, 'Mint');
    assert.equal(decodedEvents[0].args[0], wallets[0].publicKey);
    assert.equal(decodedEvents[0].args[1], 15);

    const balance = await contract.methods.balance(wallets[0].publicKey);
    assert.equal(balance.decodedResult, 15);

    const total_supply = await contract.methods.total_supply();
    assert.equal(total_supply.decodedResult, 15);
  });

  it('Fungible Token Contract: Return Extensions', async () => {
    const aex9Extensions = await contract.methods.aex9_extensions();
    assert.isEmpty(aex9Extensions.decodedResult);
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
    assert.deepEqual(metaInfo.decodedResult, {
      name: 'AE Test Token',
      symbol: 'AETT',
      decimals: 0n,
    });

    deployTestContract = await getNewContractInstance();
    const deployDecimals = await deployTestContract.deploy([
      'AE Test Token',
      10,
      'AETT',
      undefined,
    ]);
    assert.equal(deployDecimals.result.returnType, 'ok');
    const metaInfoDecimals = await deployTestContract.methods.meta_info();
    assert.deepEqual(metaInfoDecimals.decodedResult, {
      name: 'AE Test Token',
      symbol: 'AETT',
      decimals: 10n,
    });

    deployTestContract = await getNewContractInstance();
    const deployFail = await deployTestContract
      .deploy(['AE Test Token', -10, 'AETT', undefined])
      .catch((e) => e);
    assert.include(deployFail.message, 'NON_NEGATIVE_VALUE_REQUIRED');
  });

  it('Fungible Token Contract: return owner', async () => {
    const owner = await contract.methods.owner();
    assert.equal(owner.decodedResult, wallets[0].publicKey);
  });

  it('Transfer: should transfer to other account', async () => {
    let deployTestContract = await aeSdk.getContractInstance({
      source: contractContent,
      fileSystem: contractFilesystem,
    });

    const deploy = await deployTestContract.deploy([
      'AE Test Token',
      0,
      'AETT',
      100,
    ]);
    assert.equal(deploy.result.returnType, 'ok');

    await deployTestContract.methods.transfer(wallets[1].publicKey, 42);

    const balanceOfOwner = await deployTestContract.methods.balance(
      wallets[0].publicKey,
    );
    assert.equal(balanceOfOwner.decodedResult, 58);

    const total_supply = await deployTestContract.methods.total_supply();
    assert.equal(total_supply.decodedResult, 100);

    const balances = await deployTestContract.methods.balances();
    assert.deepEqual(balances.decodedResult, new Map([
      [wallets[0].publicKey, 58n],
      [wallets[1].publicKey, 42n],
    ]));
  });

  it('Transfer: should NOT transfer negative value', async () => {
    let deployTestContract = await getNewContractInstance();
    const deploy = await deployTestContract.deploy([
      'AE Test Token',
      0,
      'AETT',
      100,
    ]);
    assert.equal(deploy.result.returnType, 'ok');

    const balanceOfOwner = await deployTestContract.methods.balance(
      wallets[0].publicKey,
    );
    assert.equal(balanceOfOwner.decodedResult, 100);

    const transfer = await deployTestContract.methods
      .transfer(wallets[1].publicKey, -42)
      .catch((e) => e);
    assert.include(transfer.message, 'NON_NEGATIVE_VALUE_REQUIRED');

    const balanceOfReceiver = await deployTestContract.methods.balance(
      wallets[1].publicKey,
    );
    assert.equal(balanceOfReceiver.decodedResult, undefined);

    const total_supply = await deployTestContract.methods.total_supply();
    assert.equal(total_supply.decodedResult, 100);
  });

  it('Transfer: should NOT go below zero', async () => {
    let deployTestContract = await getNewContractInstance();
    const deploy = await deployTestContract.deploy([
      'AE Test Token',
      0,
      'AETT',
      100,
    ]);
    assert.equal(deploy.result.returnType, 'ok');

    const transfer = await deployTestContract.methods
      .transfer(wallets[1].publicKey, 101)
      .catch((e) => e);
    assert.include(transfer.message, 'ACCOUNT_INSUFFICIENT_BALANCE');

    const balanceOfOwner = await deployTestContract.methods.balance(
      wallets[0].publicKey,
    );
    assert.equal(balanceOfOwner.decodedResult, 100);

    const balanceOfReceiver = await deployTestContract.methods.balance(
      wallets[1].publicKey,
    );
    assert.equal(balanceOfReceiver.decodedResult, undefined);
  });
});
