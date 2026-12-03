# NovaMall 电商交易平台

单体 Spring Boot 应用（后端 + 前端 + 嵌入式数据库全部打在一个 jar 里），一套包直接跑起来。

- 访问入口：<https://mall.starblaze.cc.cd>
- 运行端口：`18081`（Nginx 反代到 80）
- 数据：默认 H2 文件库 `./data/mall.mv.db`，也可切 MySQL（`application-docker.yml`）

> 说明：仓库根目录已包含可运行产物 `nova-mall.jar`（约 50 MB，内含前端静态资源），
> **克隆或下载后直接 `java -jar nova-mall.jar` 即可启动**。jar 内的配置已脱敏，
> 敏感项通过下文的 environment variable 注入。

---

## 一、目录结构

```
nova-mall/
├── app/
│   ├── application.yml         本地/H2 运行配置（端口 18081）
│   └── application-docker.yml  MySQL 运行配置
├── frontend/                   前端静态资源（由 jar 内 BOOT-INF/classes/static 提取）
│   ├── index.html
│   ├── shop.html
│   ├── assets/css/app.css
│   ├── assets/icons/
│   ├── assets/screenshots/
│   ├── js/pages/
│   ├── manifest.webmanifest     PWA 清单
│   └── sw.js                    Service Worker
├── deploy/
│   ├── novamall.service         systemd 单元
│   └── nginx.conf               Nginx 反代站点
└── README.md
```

## 二、启动

```bash
# 目录约定：jar 与 data/ 同级
mkdir -p /opt/novamall && cd /opt/novamall
cp /path/to/nova-mall.jar .
mkdir -p data
java -jar nova-mall.jar --server.port=18081 \
     --spring.config.additional-location=file:./application.yml
```

或使用 systemd：

```bash
sudo cp deploy/novamall.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now novamall
systemctl status novamall --no-pager
```

Nginx：

```bash
sudo cp deploy/nginx.conf /etc/nginx/sites-available/novamall
sudo ln -sf /etc/nginx/sites-available/novamall /etc/nginx/sites-enabled/novamall
sudo nginx -t && sudo systemctl reload nginx
```

## 三、必须注入的环境变量

| 变量 | 用途 | 默认 |
|---|---|---|
| `NOVAMALL_JWT_SECRET` | 登录令牌签名密钥 | `change-me-in-env`（仅供本地） |
| `MYSQL_PASSWORD` | MySQL 模式下的数据库密码 | `change-me` |

```bash
export NOVAMALL_JWT_SECRET="$(openssl rand -hex 32)"
```

## 四、接口与页面

| 路径 | 说明 |
|---|---|
| `/` | 商城前台（PWA，可添加到主屏） |
| `/shop.html` | 商品浏览页 |
| `/api/health` | 健康检查（200 即正常） |
| `/h2-console` | H2 控制台（仅本地调试，生产请关闭） |

## 五、数据说明

- 默认 `spring.jpa.hibernate.ddl-auto=update`，首次启动自动建表；`app.demo.seed=true` 会生成演示数据。
- H2 数据文件不入库，避免把运行数据（含用户/订单）带进 Git。
