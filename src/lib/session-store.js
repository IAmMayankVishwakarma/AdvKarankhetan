export async function createSessionRecord(
  database,
  { previousTokenHash, tokenHash, userId, expiresAt },
) {
  await database.$transaction(async (transaction) => {
    if (previousTokenHash) {
      await transaction.session.deleteMany({
        where: { tokenHash: previousTokenHash },
      });
    }

    await transaction.session.create({
      data: { tokenHash, userId, expiresAt },
    });
  });
}

export async function deleteSessionRecord(database, tokenHash) {
  if (!tokenHash) return;

  await database.session.deleteMany({
    where: { tokenHash },
  });
}
