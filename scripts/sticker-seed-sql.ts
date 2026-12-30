import { DEFAULT_CATEGORIES, DEFAULT_DESIGNS } from "@/lib/stickers/defaults";
import { stickerSeedSql } from "@/lib/stickers/seedSql";

/** Prints the SQL that puts the starting sticker catalogue in the database. */
process.stdout.write(stickerSeedSql(DEFAULT_CATEGORIES, DEFAULT_DESIGNS));
