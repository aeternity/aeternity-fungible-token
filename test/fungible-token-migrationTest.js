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
const FUNGIBLE_TOKEN_MIGRATION_SOURCE =
  './contracts/examples/fungible-token-migration.aes';

describe('Fungible Token Migration Contract', () => {
  let contract,
    migrationTokenContract,
    aeSdk,
    contractContent,
    contractFilesystem,
    migrationContractContent,
    migrationContractFilesystem;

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

      // a filesystem object must be passed to the compiler if the contract uses custom includes
      migrationContractFilesystem = utils.getFilesystem(
        FUNGIBLE_TOKEN_MIGRATION_SOURCE,
      );
      // get content of contract
      migrationContractContent = utils.getContractContent(
        FUNGIBLE_TOKEN_MIGRATION_SOURCE,
      );
    } catch (err) {
      console.error(err);
      assert.fail('Could not initialize contract instance');
    }
  });

  it('Fungible Token Contract: Deploy token to be migrated', async () => {
    contract = await aeSdk.getContractInstance({
      source: contractContent,
      fileSystem: contractFilesystem,
    });
    const deploy = await contract.deploy([
      'AE Test Token',
      0,
      'AETT',
      undefined,
    ]);
    assert.equal(deploy.result.returnType, 'ok', 'Contract was not deployed.');
  });

  it('Fungible Token Contract: Return Extensions', async () => {
    const aex9Extensions = await contract.methods.aex9_extensions();
    assert.include(aex9Extensions.decodedResult, 'swappable');
    assert.include(aex9Extensions.decodedResult, 'mintable');
  });

  it('Fungible Token Contract: Swap', async () => {
    await contract.methods.mint(wallets[0].publicKey, 10);
    const swap = await contract.methods.swap();
    assert.equal(swap.decodedEvents[0].name, 'Swap');
    assert.equal(swap.decodedEvents[0].args[0], wallets[0].publicKey);
    assert.equal(swap.decodedEvents[0].args[1], 10);

    const check_swap = await contract.methods.check_swap(wallets[0].publicKey);
    assert.equal(check_swap.decodedResult, 10);
    const balance = await contract.methods.balance(wallets[0].publicKey);
    assert.equal(balance.decodedResult, 0);
  });

  it('Migration Token: Initialize Token to be migrated to', async () => {
    migrationTokenContract = await aeSdk
      .getContractInstance({
        source: migrationContractContent,
        fileSystem: migrationContractFilesystem,
      })
      .catch(console.error);

    const deploy = await migrationTokenContract
      .deploy(['AE Test Token', 0, 'AETT', contract.deployInfo.address])
      .catch(console.error);

    assert.equal(deploy.result.returnType, 'ok', 'Contract was not deployed.');

    const check_swap = await contract.methods.check_swap(wallets[0].publicKey);
    assert.equal(check_swap.decodedResult, 10);

    const migrate = await migrationTokenContract.methods.migrate();
    assert.equal(migrate.decodedEvents[0].name, 'Mint');
    assert.equal(migrate.decodedEvents[0].args[0], wallets[0].publicKey);
    assert.equal(migrate.decodedEvents[0].args[1], 10);
    assert.equal(migrate.result.returnType, 'ok');
  });

  it('Migration Token: User with no swapped tokens', async () => {
    const migrate = await migrationTokenContract.methods
      .migrate({
        onAccount: utils.getDefaultAccounts()[1],
      })
      .catch((e) => e);
    assert.include(migrate.message, 'MIGRATION_AMOUNT_NOT_GREATER_ZERO');
  });

  it('Migration Token: User already migrated', async () => {
    const migrate = await migrationTokenContract.methods
      .migrate()
      .catch((e) => e);
    assert.include(migrate.message, 'ACCOUNT_ALREADY_MIGRATED');
  });
});
