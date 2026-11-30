// 测试环境：集成测试使用独立的测试库
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgresql://lianc:lianc@localhost:5432/lianc_test?schema=public";
process.env.DEMO_MODE = "true";
process.env.SESSION_SECRET = process.env.SESSION_SECRET ?? "test-secret-test-secret-test-secret";
process.env.STORAGE_DRIVER = "local";
process.env.STORAGE_LOCAL_DIR = "./data/test-storage";
process.env.UPLOAD_TMP_DIR = "./data/test-uploads";
// 测试里手动调用 dispatchWx()，不启用后台定时投递
process.env.WX_DISPATCH_DISABLED = "true";
process.env.WX_PROVIDER = "mock";
