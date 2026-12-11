
module.exports = function (grunt) {

    grunt.initConfig({

        // ==========================================
        // COMPILAR SASS
        // ==========================================
        sass: {
            dist: {
                options: {
                    implementation: require("sass"),
                    sourceMap: true
                },
                files: [
                    {
                        expand: true,
                        cwd: "css",
                        src: ["*.scss"],
                        dest: "css",
                        ext: ".css"
                    }
                ]
            }
        },

        // ==========================================
        // VIGILAR CAMBIOS
        // ==========================================
        watch: {
            sass: {
                files: ["css/*.scss"],
                tasks: ["sass"]
            }
        },

        // ==========================================
        // SERVIDOR LOCAL
        // ==========================================
        browserSync: {
            dev: {
                bsFiles: {
                    src: [
                        "*.html",
                        "css/*.css",
                        "javasScript/*.js"
                    ]
                },
                options: {
                    watchTask: true,
                    server: {
                        baseDir: "./"
                    },
                    startPath: "index.html"
                }
            }
        }

    });

    grunt.loadNpmTasks("grunt-contrib-watch");
    grunt.loadNpmTasks("grunt-sass");
    grunt.loadNpmTasks("grunt-browser-sync");

    // ==========================================
    // TAREA PRINCIPAL
    // ==========================================
    grunt.registerTask("default", [
        "sass",
        "browserSync",
        "watch"
    ]);

};
