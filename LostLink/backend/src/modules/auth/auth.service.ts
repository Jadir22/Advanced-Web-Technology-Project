import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { JwtService } from "@nestjs/jwt";
import { QueryFailedError, Repository } from "typeorm";
import * as argon2 from "argon2";
import * as bcrypt from "bcrypt";

import {
  User,
  UserRole,
} from "../users/entities/user.entity";

import { RegisterDto } from "./dto/register.dto";
import { LoginDto } from "./dto/login.dto";

const BCRYPT_SALT_ROUNDS = 12;
const BCRYPT_MAX_PASSWORD_BYTES = 72;

export interface SafeUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  isActive: boolean;
}

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly jwtService: JwtService,
  ) {}

  private toSafeUser(user: User): SafeUser {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      isActive: user.isActive,
    };
  }

  async register(dto: RegisterDto): Promise<SafeUser> {
    const email = dto.email.trim().toLowerCase();

    if (
      Buffer.byteLength(dto.password, "utf8") >
      BCRYPT_MAX_PASSWORD_BYTES
    ) {
      throw new BadRequestException(
        "Password must not exceed 72 bytes",
      );
    }

    const existingUser = await this.userRepository.findOne({
      where: { email },
    });

    if (existingUser) {
      throw new ConflictException(
        "Email is already registered",
      );
    }

    const passwordHash = await bcrypt.hash(
      dto.password,
      BCRYPT_SALT_ROUNDS,
    );

    const user = this.userRepository.create({
      name: dto.name.trim(),
      email,
      passwordHash,
      role: UserRole.USER,
      isActive: true,
    });

    try {
      const savedUser = await this.userRepository.save(user);
      return this.toSafeUser(savedUser);
    } catch (error: unknown) {
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string }).code ===
          "23505"
      ) {
        throw new ConflictException(
          "Email is already registered",
        );
      }

      throw error;
    }
  }

  async login(dto: LoginDto) {
    const email = dto.email.trim().toLowerCase();

    const user = await this.userRepository
      .createQueryBuilder("user")
      .addSelect("user.passwordHash")
      .where("LOWER(user.email) = :email", { email })
      .getOne();

    if (!user || !user.isActive) {
      throw new UnauthorizedException(
        "Invalid email or password",
      );
    }

    const passwordBytes = Buffer.byteLength(
      dto.password,
      "utf8",
    );

    const isLegacyHash =
      user.passwordHash.startsWith("$argon2id$");

    let passwordValid = false;

    if (isLegacyHash) {
      passwordValid = await argon2.verify(
        user.passwordHash,
        dto.password,
      );
    } else if (
      /^\$2[ab]\$/.test(user.passwordHash) &&
      passwordBytes <= BCRYPT_MAX_PASSWORD_BYTES
    ) {
      passwordValid = await bcrypt.compare(
        dto.password,
        user.passwordHash,
      );
    }

    if (!passwordValid) {
      throw new UnauthorizedException(
        "Invalid email or password",
      );
    }

    // Migrate legacy Argon2id passwords after successful login.
    if (
      isLegacyHash &&
      passwordBytes <= BCRYPT_MAX_PASSWORD_BYTES
    ) {
      const newPasswordHash = await bcrypt.hash(
        dto.password,
        BCRYPT_SALT_ROUNDS,
      );

      const result = await this.userRepository.update(
        {
          id: user.id,
          passwordHash: user.passwordHash,
          isActive: true,
        },
        {
          passwordHash: newPasswordHash,
        },
      );

      if (result.affected !== 1) {
        throw new UnauthorizedException(
          "Please try logging in again",
        );
      }
    }

    const accessToken = await this.jwtService.signAsync({
      sub: user.id,
    });

    return {
      accessToken,
      tokenType: "Bearer",
      expiresIn: 3600,
      user: this.toSafeUser(user),
    };
  }
}