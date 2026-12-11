import {defineConfig} from 'vite';
import {fileURLToPath} from 'node:url';
export default defineConfig({root:fileURLToPath(new URL('.',import.meta.url)),envDir:fileURLToPath(new URL('..',import.meta.url)),base:'/app/',build:{outDir:'dist',emptyOutDir:true},server:{host:'127.0.0.1',port:8792}});
