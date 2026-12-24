// Every file in ./en is one area of the site; adding a file is enough.
const files = import.meta.glob('./en/*.js', { eager: true, import: 'default' });
export default Object.assign({}, ...Object.values(files));
