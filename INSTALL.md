# Install ai-devkit

## Install globally (once per machine)

```bash
npm install -g git+ssh://git@github.com:YOUR_USERNAME/ai-devkit.git#main
```

From a local clone:

```bash
cd ai-devkit
npm install -g .
```

Check:

```bash
ai-devkit --version
```

## Use in any repo

```bash
cd /path/to/your-app
ai-devkit install
```

Re-run `ai-devkit install` after upgrading the global package.

## Update global install

```bash
npm install -g git+ssh://git@github.com:YOUR_USERNAME/ai-devkit.git#main
```
