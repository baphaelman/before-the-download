[stripgen](https://github.com/Lumenman/stripgen/tree/82f6c8cb73b0323533e7895a44db64df827d5d45) by Lumenman. The included package contains the format and image modules only, under the [MIT license](LICENSE).

The only local adaptation is in the image reader. An optional `with_grid` argument to `_read` exposes the intensity raster and coordinates used for the initial reading. The ordinary path still produces the upstream result.
