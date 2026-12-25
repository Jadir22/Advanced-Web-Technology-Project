import "reflect-metadata";

import { strict as assert } from "node:assert";
import { randomUUID } from "node:crypto";
import * as dotenv from "dotenv";
import * as argon2 from "argon2";
import * as bcrypt from "bcrypt";

import {
  BadRequestException,
  ConflictException,
  UnauthorizedException,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { DataSource } from "typeorm";

import { dataSourceOptions } from "../config/database.config";
import { User, UserRole } from "../modules/users/entities/user.entity";
import { AuthService } from "../modules/auth/auth.service";

dotenv.config();

async function runTests() {
  const secret = process.env.JWT_BEARER_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error("Configure a strong JWT_BEARER_SECRET first");
  }

  const dataSource = new DataSource(dataSourceOptions);
  await dataSource.initialize();

  const runner = dataSource.createQueryRunner();

  try {
    await runner.connect();
    await runner.startTransaction();

    console.log("Database connected.");
    console.log("Testing authentication core...");

    const userRepository = runner.manager.getRepository(User);

    const jwtService = new JwtService({
      secret,
      signOptions: { expiresIn: "1h" },
    });

    const authService = new AuthService(userRepository, jwtService);

    const getStoredUser = (id: string) =>
      userRepository
        .createQueryBuilder("user")
        .addSelect("user.passwordHash")
        .where("user.id = :id", { id })
        .getOneOrFail();

    const email = `auth-${randomUUID()}@example.test`;

    const credentials = {
      name: "Test User",
      email,
      password: "StrongPassword123!",
    };

    // Test 1: Registration
    const user = await authService.register(credentials);

    assert.ok(user.id);
    assert.equal(user.email, email);
    assert.equal(user.role, UserRole.USER);
    assert.equal(user.isActive, true);
    assert.equal("passwordHash" in user, false);

    console.log("PASS 1: User registered.");

    // Test 2: bcrypt password hashing
    const storedUser = await getStoredUser(user.id);

    assert.notEqual(storedUser.passwordHash, credentials.password);
    assert.match(storedUser.passwordHash, /^\$2[ab]\$12\$/);

    assert.ok(
      await bcrypt.compare(
        credentials.password,
        storedUser.passwordHash,
      ),
    );

    console.log("PASS 2: Password hashed using bcrypt.");

    // Test 3: Duplicate email
    await assert.rejects(
      () => authService.register(credentials),
      ConflictException,
    );

    console.log("PASS 3: Duplicate email rejected.");

    // Test 4: Incorrect password
    await assert.rejects(
      () =>
        authService.login({
          email,
          password: "WrongPassword123!",
        }),
      UnauthorizedException,
    );

    console.log("PASS 4: Incorrect password rejected.");

    // Test 5: Successful login
    const loginResult = await authService.login({
      email: email.toUpperCase(),
      password: credentials.password,
    });

    assert.ok(loginResult.accessToken);
    assert.equal(loginResult.tokenType, "Bearer");
    assert.equal(loginResult.user.id, user.id);
    assert.equal("passwordHash" in loginResult.user, false);

    console.log("PASS 5: Valid bcrypt login.");

    // Test 6: JWT verification
    const payload = await jwtService.verifyAsync<{
      sub: string;
    }>(loginResult.accessToken);

    assert.equal(payload.sub, user.id);

    console.log("PASS 6: JWT verified.");

    // Test 7: Inactive account
    await userRepository.update(user.id, {
      isActive: false,
    });

    await assert.rejects(
      () =>
        authService.login({
          email,
          password: credentials.password,
        }),
      UnauthorizedException,
    );

    console.log("PASS 7: Inactive user rejected.");

    // Prepare legacy Argon2id account
    const legacyPassword = "LegacyPassword123!";

    const legacyHash = await argon2.hash(legacyPassword, {
      type: argon2.argon2id,
    });

    const legacyUser = await userRepository.save(
      userRepository.create({
        name: "Legacy User",
        email: `legacy-${randomUUID()}@example.test`,
        passwordHash: legacyHash,
        role: UserRole.USER,
        isActive: true,
      }),
    );

    // Test 8: Incorrect legacy password
    await assert.rejects(
      () =>
        authService.login({
          email: legacyUser.email,
          password: "IncorrectLegacyPassword",
        }),
      UnauthorizedException,
    );

    assert.equal(
      (await getStoredUser(legacyUser.id)).passwordHash,
      legacyHash,
    );

    console.log("PASS 8: Incorrect legacy password rejected.");

    // Test 9: Successful legacy migration
    const legacyLogin = await authService.login({
      email: legacyUser.email,
      password: legacyPassword,
    });

    assert.ok(legacyLogin.accessToken);

    const migratedUser = await getStoredUser(legacyUser.id);

    assert.match(migratedUser.passwordHash, /^\$2[ab]\$12\$/);

    assert.ok(
      await bcrypt.compare(
        legacyPassword,
        migratedUser.passwordHash,
      ),
    );

    console.log("PASS 9: Argon2id migrated to bcrypt.");

    // Test 10: Login after migration
    const migratedLogin = await authService.login({
      email: legacyUser.email,
      password: legacyPassword,
    });

    assert.ok(migratedLogin.accessToken);

    console.log("PASS 10: Migrated user login successful.");

    // Test 11: Oversized UTF-8 registration password
    await assert.rejects(
      () =>
        authService.register({
          name: "Long Password User",
          email: `long-${randomUUID()}@example.test`,
          password: "অ".repeat(30),
        }),
      BadRequestException,
    );

    console.log("PASS 11: Oversized password rejected.");

    // Test 12: bcrypt truncation protection
    const boundaryPassword = "A".repeat(72);

    const boundaryUser = await authService.register({
      name: "Boundary Test User",
      email: `boundary-${randomUUID()}@example.test`,
      password: boundaryPassword,
    });

    await assert.rejects(
      () =>
        authService.login({
          email: boundaryUser.email,
          password: boundaryPassword + "B",
        }),
      UnauthorizedException,
    );

    console.log("PASS 12: bcrypt truncation prevented.");

    // Test 13: Preserve oversized legacy password
    const longLegacyPassword = "L".repeat(80);

    const longLegacyHash = await argon2.hash(longLegacyPassword, {
      type: argon2.argon2id,
    });

    const longLegacyUser = await userRepository.save(
      userRepository.create({
        name: "Long Legacy User",
        email: `long-legacy-${randomUUID()}@example.test`,
        passwordHash: longLegacyHash,
        role: UserRole.USER,
        isActive: true,
      }),
    );

    const longLegacyLogin = await authService.login({
      email: longLegacyUser.email,
      password: longLegacyPassword,
    });

    assert.ok(longLegacyLogin.accessToken);

    assert.equal(
      (await getStoredUser(longLegacyUser.id)).passwordHash,
      longLegacyHash,
    );

    console.log("PASS 13: Long legacy password preserved.");

    console.log("ALL 13 AUTH CORE TESTS PASSED.");
  } finally {
    try {
      if (runner.isTransactionActive) {
        await runner.rollbackTransaction();
        console.log("Test data rolled back.");
      }
    } finally {
      await runner.release();
      await dataSource.destroy();
    }
  }
}

runTests().catch((error: unknown) => {
  console.error("TEST FAILED:", error);
  process.exitCode = 1;
});