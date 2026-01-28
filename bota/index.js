require("dotenv").config();
const {
  Client,
  GatewayIntentBits,
  REST,
  Routes,
  SlashCommandBuilder,
  Events
} = require("discord.js");

// =========================
// 클라이언트
// =========================
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.DirectMessages
  ]
});

// =========================
// 유틸
// =========================
const sleep = ms => new Promise(res => setTimeout(res, ms));

// 🔥 현재 DM 작업 상태 저장
const dmTasks = new Map();

// =========================
// 슬래시 커맨드 정의
// =========================
const dmCommand = new SlashCommandBuilder()
  .setName("dm")
  .setDescription("지정한 유저에게 DM 보내기")
  .addUserOption(option =>
    option.setName("user").setDescription("DM 받을 유저").setRequired(true)
  )
  .addStringOption(option =>
    option.setName("message").setDescription("보낼 메시지").setRequired(true)
  )
  .addIntegerOption(option =>
    option
      .setName("count")
      .setDescription("반복 횟수 (최대 1000)")
      .setMinValue(1)
      .setMaxValue(1000)
      .setRequired(false)
  );

const stopCommand = new SlashCommandBuilder()
  .setName("dm_stop")
  .setDescription("진행 중인 DM 전송을 중단합니다");

// =========================
// 🔥 슬래시 커맨드 등록 (여기만 수정됨)
// =========================
const rest = new REST({ version: "10" }).setToken(process.env.TOKEN);

(async () => {
  await rest.put(
    Routes.applicationGuildCommands(
      process.env.CLIENT_ID,
      process.env.GUILD_ID
    ),
    {
      body: [
        dmCommand.toJSON(),
        stopCommand.toJSON()
      ]
    }
  );
  console.log("✅ 길드 슬래시 커맨드 등록 완료");
})();

// =========================
// 이벤트
// =========================
client.once(Events.ClientReady, () => {
  console.log(`🤖 로그인됨: ${client.user.tag}`);
});

client.on(Events.InteractionCreate, async interaction => {
  if (!interaction.isChatInputCommand()) return;

  // =========================
  // /dm_stop
  // =========================
  if (interaction.commandName === "dm_stop") {
    const task = dmTasks.get(interaction.user.id);

    if (!task) {
      await interaction.reply({
        content: "❌ 중단할 DM 작업이 없습니다.",
        ephemeral: true
      });
      return;
    }

    task.stop = true;

    await interaction.reply({
      content: "🛑 DM 전송을 중단했습니다.",
      ephemeral: true
    });
    return;
  }

  // =========================
  // /dm
  // =========================
  if (interaction.commandName !== "dm") return;

  await interaction.deferReply({ ephemeral: true });

  const user = interaction.options.getUser("user");
  const message = interaction.options.getString("message");
  const count = interaction.options.getInteger("count") ?? 1;

  // 🔒 봇/자기 자신 차단
  if (user.id === client.user.id) {
    await interaction.editReply("❌ 봇 자신에게는 DM을 보낼 수 없습니다.");
    return;
  }
  if (user.bot) {
    await interaction.editReply("❌ 봇 계정에게는 DM을 보낼 수 없습니다.");
    return;
  }

  const task = { stop: false };
  dmTasks.set(interaction.user.id, task);

  let success = 0;

  for (let i = 0; i < count; i++) {
    if (task.stop) break;

    try {
      await user.send(message);
      success++;
      await sleep(600);

      if (success % 50 === 0) {
        await interaction.editReply(
          `📨 DM 전송 중... ${success}/${count}`
        );
      }
    } catch (err) {
      console.log("❌ DM 실패:", err.message);
      await sleep(5000);
      i--;
    }
  }

  dmTasks.delete(interaction.user.id);

  await interaction.editReply(
    task.stop
      ? `🛑 DM 전송 중단됨 (${success}회 전송)`
      : `✅ ${user.tag} 에게 DM ${success}회 전송 완료`
  );
});

// =========================
// 로그인
// =========================
client.login(process.env.TOKEN);
